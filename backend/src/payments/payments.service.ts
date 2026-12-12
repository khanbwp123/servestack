import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import Stripe from 'stripe';
import { Order } from '../orders/entities/order.entity';
import { PaymentMethod, PaymentStatus } from '../common/enums';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly stripe: Stripe | null;
  private readonly currency: string;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
  ) {
    const secretKey = this.configService.get<string>('STRIPE_SECRET_KEY', '').trim();
    this.currency = this.configService
      .get<string>('STRIPE_CURRENCY', 'pkr')
      .toLowerCase();

    this.stripe = secretKey
      ? new Stripe(secretKey)
      : null;

    if (!this.stripe) {
      this.logger.warn(
        'STRIPE_SECRET_KEY is not configured — Stripe endpoints will run in simulated test mode.',
      );
    }
  }

  /**
   * Creates a Stripe PaymentIntent for an existing order using server-calculated order.total.
   */
  async createPaymentIntent(orderId: number) {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException(`Order #${orderId} not found`);
    }
    if (order.paymentStatus === PaymentStatus.PAID) {
      throw new BadRequestException(`Order #${orderId} is already paid`);
    }

    const amountInSmallestUnit = Math.round(Number(order.total) * 100);
    if (amountInSmallestUnit <= 0) {
      throw new BadRequestException('Order total must be greater than zero');
    }

    if (this.stripe) {
      const intent = await this.stripe.paymentIntents.create({
        amount: amountInSmallestUnit,
        currency: this.currency,
        metadata: {
          orderId: String(order.id),
          orderNumber: order.orderNumber,
        },
        automatic_payment_methods: { enabled: true },
      });

      order.paymentMethod = PaymentMethod.STRIPE;
      order.stripePaymentIntentId = intent.id;
      await this.orderRepo.save(order);

      return {
        mode: 'stripe',
        orderId: order.id,
        orderNumber: order.orderNumber,
        amount: Number(order.total),
        currency: this.currency.toUpperCase(),
        paymentIntentId: intent.id,
        clientSecret: intent.client_secret,
        status: intent.status,
      };
    }

    // Simulated Stripe test mode when no STRIPE_SECRET_KEY is set
    const simulatedId = `pi_sim_${order.id}_${Date.now()}`;
    const simulatedSecret = `${simulatedId}_secret_test`;

    order.paymentMethod = PaymentMethod.STRIPE;
    order.stripePaymentIntentId = simulatedId;
    await this.orderRepo.save(order);

    return {
      mode: 'simulated',
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: Number(order.total),
      currency: this.currency.toUpperCase(),
      paymentIntentId: simulatedId,
      clientSecret: simulatedSecret,
      status: 'requires_payment_method',
      note: 'Configure STRIPE_SECRET_KEY in .env to connect to live/test Stripe API.',
    };
  }

  /**
   * Verifies payment status with Stripe (or confirms simulated intent) and updates Order.paymentStatus = PAID.
   */
  async confirmPayment(orderId: number, paymentIntentId?: string) {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException(`Order #${orderId} not found`);
    }

    const intentId = paymentIntentId || order.stripePaymentIntentId;
    if (!intentId) {
      throw new BadRequestException(
        'No PaymentIntent found for this order. Call /payments/create-intent first.',
      );
    }

    if (this.stripe && !intentId.startsWith('pi_sim_')) {
      const intent = await this.stripe.paymentIntents.retrieve(intentId);
      if (intent.status !== 'succeeded') {
        throw new BadRequestException(
          `Stripe PaymentIntent status is "${intent.status}", not "succeeded"`,
        );
      }
    }

    order.paymentMethod = PaymentMethod.STRIPE;
    order.paymentStatus = PaymentStatus.PAID;
    order.stripePaymentIntentId = intentId;
    await this.orderRepo.save(order);

    return {
      message: `Payment confirmed for order ${order.orderNumber}`,
      orderId: order.id,
      orderNumber: order.orderNumber,
      paymentIntentId: intentId,
      paymentStatus: order.paymentStatus,
      amountPaid: Number(order.total),
    };
  }

  async refundPayment(orderId: number) {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException(`Order #${orderId} not found`);
    }
    if (order.paymentStatus !== PaymentStatus.PAID) {
      throw new BadRequestException('Only PAID orders can be refunded');
    }

    if (
      this.stripe &&
      order.stripePaymentIntentId &&
      !order.stripePaymentIntentId.startsWith('pi_sim_')
    ) {
      await this.stripe.refunds.create({
        payment_intent: order.stripePaymentIntentId,
      });
    }

    order.paymentStatus = PaymentStatus.REFUNDED;
    await this.orderRepo.save(order);

    return {
      message: `Order ${order.orderNumber} refunded successfully`,
      orderId: order.id,
      paymentStatus: order.paymentStatus,
    };
  }

  async handleWebhook(payload: any, signature?: string) {
    const webhookSecret = this.configService.get<string>('STRIPE_WEBHOOK_SECRET');
    let event = payload;

    if (this.stripe && webhookSecret && signature && Buffer.isBuffer(payload)) {
      event = this.stripe.webhooks.constructEvent(
        payload,
        signature,
        webhookSecret,
      );
    }

    const type = event?.type;
    const intent = event?.data?.object;

    if (type === 'payment_intent.succeeded' && intent?.id) {
      const order = await this.orderRepo.findOne({
        where: { stripePaymentIntentId: intent.id },
      });
      if (order) {
        order.paymentStatus = PaymentStatus.PAID;
        await this.orderRepo.save(order);
      }
    } else if (type === 'payment_intent.payment_failed' && intent?.id) {
      const order = await this.orderRepo.findOne({
        where: { stripePaymentIntentId: intent.id },
      });
      if (order) {
        order.paymentStatus = PaymentStatus.FAILED;
        await this.orderRepo.save(order);
      }
    }

    return { received: true, eventType: type ?? 'unknown' };
  }
}
