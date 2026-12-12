import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Between, DataSource, Repository } from 'typeorm';
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import {
  CreateOrderDto,
  CreateOrderItemStandaloneDto,
  UpdateOrderDto,
  UpdateOrderItemStandaloneDto,
  WhatsappHandoffDto,
} from './dto/order.dto';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';
import { RiderProfile } from '../riders/entities/rider-profile.entity';
import { PromotionsService } from '../promotions/promotions.service';
import { InventoryService } from '../inventory/inventory.service';
import {
  DeliveryStatus,
  OrderSource,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../common/enums';
import { AuthUser } from '../common/decorators/current-user.decorator';

const ALLOWED_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING]: [
    OrderStatus.ACCEPTED,
    OrderStatus.PREPARING,
    OrderStatus.REJECTED,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.ACCEPTED]: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
  [OrderStatus.PREPARING]: [OrderStatus.READY, OrderStatus.CANCELLED],
  [OrderStatus.READY]: [
    OrderStatus.OUT_FOR_DELIVERY,
    OrderStatus.COMPLETED,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.OUT_FOR_DELIVERY]: [
    OrderStatus.COMPLETED,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.REJECTED]: [],
  [OrderStatus.CANCELLED]: [],
};

@Injectable()
export class OrdersService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly promotionsService: PromotionsService,
    private readonly inventoryService: InventoryService,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(MenuItem)
    private readonly menuItemRepo: Repository<MenuItem>,
    @InjectRepository(RiderProfile)
    private readonly riderRepo: Repository<RiderProfile>,
  ) {}

  /**
   * Transactional order creation (Deliverable 2 Section 4.8 & 5.2):
   * - Never trusts client prices/totals; fetches authoritative MenuItem prices from DB.
   * - Persists Order + OrderItems with unitPrice snapshots inside a single transaction.
   * - Deducts recipe ingredients from InventoryItem and triggers auto-reorder if Qty < reorderLevel (< 5).
   */
  async create(dto: CreateOrderDto, actor?: AuthUser | null) {
    return this.dataSource.transaction(async (manager) => {
      const menuRepo = manager.getRepository(MenuItem);
      const orderRepo = manager.getRepository(Order);
      const orderItemRepo = manager.getRepository(OrderItem);
      const inventoryRepo = manager.getRepository(InventoryItem);

      let subtotal = 0;
      const resolvedLines: {
        menuItem: MenuItem;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
      }[] = [];

      for (const reqItem of dto.items) {
        const menuItem = await menuRepo.findOne({
          where: { id: reqItem.menuItemId },
          relations: ['ingredients'],
        });
        if (!menuItem) {
          throw new NotFoundException(`Menu item #${reqItem.menuItemId} not found`);
        }
        if (!menuItem.isAvailable) {
          throw new BadRequestException(
            `Menu item "${menuItem.name}" is currently unavailable`,
          );
        }

        const unitPrice = Number(menuItem.price);
        const lineTotal = Number((unitPrice * reqItem.quantity).toFixed(2));
        subtotal += lineTotal;

        resolvedLines.push({
          menuItem,
          quantity: reqItem.quantity,
          unitPrice,
          lineTotal,
        });
      }

      subtotal = Number(subtotal.toFixed(2));

      let discount = 0;
      let promotionId: number | null = null;
      if (dto.promoCode) {
        const promo = await this.promotionsService.findValidByCode(
          dto.promoCode,
          subtotal,
        );
        discount = this.promotionsService.calculateDiscount(promo, subtotal);
        promotionId = promo.id;
      }

      const taxableAmount = Math.max(0, subtotal - discount);
      const tax = Number((taxableAmount * 0.0).toFixed(2)); // Tax configurable; default 0 unless specified
      const total = Number((taxableAmount + tax).toFixed(2));

      const isStaffOrAdmin =
        actor?.role === UserRole.ADMIN || actor?.role === UserRole.STAFF;

      const orderNumber = `ORD-${Date.now().toString().slice(-6)}-${Math.floor(
        100 + Math.random() * 900,
      )}`;

      const order = orderRepo.create({
        orderNumber,
        createdById: isStaffOrAdmin ? actor!.id : null,
        customerId: actor?.role === UserRole.CUSTOMER ? actor.id : null,
        customerName: dto.customerName ?? actor?.name ?? 'Walk-in Customer',
        customerPhone: dto.customerPhone ?? null,
        source: dto.source ?? (isStaffOrAdmin ? OrderSource.POS : OrderSource.ONLINE),
        status: OrderStatus.PENDING,
        subtotal,
        discount,
        tax,
        total,
        paymentMethod: dto.paymentMethod ?? PaymentMethod.CASH,
        paymentStatus:
          dto.paymentStatus ??
          (isStaffOrAdmin && (dto.paymentMethod ?? PaymentMethod.CASH) === PaymentMethod.CASH
            ? PaymentStatus.PAID
            : PaymentStatus.PENDING),
        promotionId,
        deliveryAddress: dto.deliveryAddress ?? null,
        deliveryLat: dto.deliveryLat ?? null,
        deliveryLng: dto.deliveryLng ?? null,
        deliveryStatus: DeliveryStatus.UNASSIGNED,
        notes: dto.notes ?? null,
      });

      const savedOrder = await orderRepo.save(order);

      const autoReordersTriggered: number[] = [];

      for (const line of resolvedLines) {
        const orderItem = orderItemRepo.create({
          orderId: savedOrder.id,
          menuItemId: line.menuItem.id,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          lineTotal: line.lineTotal,
        });
        await orderItemRepo.save(orderItem);

        // Deduct linked recipe ingredients & trigger auto-reorder if Qty < reorderLevel (default 5)
        if (line.menuItem.ingredients && line.menuItem.ingredients.length > 0) {
          for (const ing of line.menuItem.ingredients) {
            const inv = await inventoryRepo.findOne({
              where: { id: ing.inventoryItemId },
            });
            if (inv) {
              const deduction = Number(ing.quantityRequired) * line.quantity;
              inv.quantityOnHand = Number(
                Math.max(0, Number(inv.quantityOnHand) - deduction).toFixed(2),
              );
              await inventoryRepo.save(inv);

              const autoPurchase =
                await this.inventoryService.checkAndTriggerAutoReorder(
                  inv,
                  actor?.id ?? null,
                  manager,
                );
              if (autoPurchase) {
                autoReordersTriggered.push(autoPurchase.id);
              }
            }
          }
        }
      }

      const fullOrder = await orderRepo.findOne({
        where: { id: savedOrder.id },
        relations: ['items', 'items.menuItem', 'rider', 'rider.user', 'promotion'],
      });

      return {
        ...fullOrder,
        autoReordersTriggered,
      };
    });
  }

  async findAll(filters?: {
    status?: OrderStatus;
    source?: OrderSource;
    from?: string;
    to?: string;
    customerId?: number;
    riderId?: number;
  }) {
    const where: any = {};
    if (filters?.status) where.status = filters.status;
    if (filters?.source) where.source = filters.source;
    if (filters?.customerId) where.customerId = filters.customerId;
    if (filters?.riderId) where.riderId = filters.riderId;
    if (filters?.from && filters?.to) {
      where.createdAt = Between(new Date(filters.from), new Date(filters.to));
    }

    return this.orderRepo.find({
      where,
      relations: ['items', 'items.menuItem', 'rider', 'rider.user', 'createdBy'],
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: number): Promise<Order> {
    const order = await this.orderRepo.findOne({
      where: { id },
      relations: [
        'items',
        'items.menuItem',
        'rider',
        'rider.user',
        'createdBy',
        'customer',
        'promotion',
      ],
    });
    if (!order) {
      throw new NotFoundException(`Order #${id} not found`);
    }
    return order;
  }

  async update(id: number, dto: UpdateOrderDto): Promise<Order> {
    const order = await this.findOne(id);
    if (dto.status && dto.status !== order.status) {
      return this.updateStatus(id, dto.status);
    }
    if (dto.paymentMethod !== undefined) order.paymentMethod = dto.paymentMethod;
    if (dto.paymentStatus !== undefined) order.paymentStatus = dto.paymentStatus;
    if (dto.notes !== undefined) order.notes = dto.notes;
    await this.orderRepo.save(order);
    return this.findOne(id);
  }

  async updateStatus(
    id: number,
    nextStatus: OrderStatus,
    reason?: string,
  ): Promise<Order> {
    const order = await this.findOne(id);
    const allowed = ALLOWED_STATUS_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(nextStatus)) {
      throw new BadRequestException(
        `Invalid order status transition from ${order.status} to ${nextStatus}. Allowed: [${allowed.join(', ')}]`,
      );
    }

    const now = new Date();
    order.status = nextStatus;

    if (nextStatus === OrderStatus.ACCEPTED) order.acceptedAt = now;
    if (nextStatus === OrderStatus.PREPARING) order.preparingAt = now;
    if (nextStatus === OrderStatus.READY) order.readyAt = now;
    if (nextStatus === OrderStatus.COMPLETED) order.completedAt = now;
    if (nextStatus === OrderStatus.REJECTED && reason) {
      order.rejectionReason = reason;
    }

    await this.orderRepo.save(order);
    return this.findOne(id);
  }

  /**
   * Restaurant Side Panel: Accept Order (Instructor Note #1)
   */
  async acceptOrder(id: number): Promise<Order> {
    return this.updateStatus(id, OrderStatus.ACCEPTED);
  }

  /**
   * Restaurant Side Panel: Reject Order with reason (Instructor Note #1)
   */
  async rejectOrder(id: number, reason: string): Promise<Order> {
    return this.updateStatus(id, OrderStatus.REJECTED, reason);
  }

  /**
   * Rider Dispatch: Assign a rider to an order (Instructor Note #1)
   */
  async assignRider(orderId: number, riderId: number): Promise<Order> {
    const order = await this.findOne(orderId);
    if (
      [OrderStatus.REJECTED, OrderStatus.CANCELLED, OrderStatus.COMPLETED].includes(
        order.status,
      )
    ) {
      throw new BadRequestException(
        `Cannot assign a rider to an order with status ${order.status}`,
      );
    }

    const rider = await this.riderRepo.findOne({
      where: { id: riderId },
      relations: ['user'],
    });
    if (!rider) {
      throw new NotFoundException(`Rider #${riderId} not found`);
    }

    order.riderId = rider.id;
    order.deliveryStatus = DeliveryStatus.ASSIGNED;
    rider.isAvailable = false;

    await this.riderRepo.save(rider);
    await this.orderRepo.save(order);

    return this.findOne(orderId);
  }

  /**
   * Rider Module: Update delivery status & synchronize order status
   */
  async updateDeliveryStatus(
    orderId: number,
    deliveryStatus: DeliveryStatus,
    actor: AuthUser,
  ): Promise<Order> {
    const order = await this.findOne(orderId);

    if (actor.role === UserRole.RIDER) {
      const riderProfile = await this.riderRepo.findOne({
        where: { userId: actor.id },
      });
      if (!riderProfile || order.riderId !== riderProfile.id) {
        throw new BadRequestException('This order is not assigned to you');
      }
    }

    order.deliveryStatus = deliveryStatus;

    if (deliveryStatus === DeliveryStatus.OUT_FOR_DELIVERY) {
      order.status = OrderStatus.OUT_FOR_DELIVERY;
    } else if (deliveryStatus === DeliveryStatus.DELIVERED) {
      const now = new Date();
      order.status = OrderStatus.COMPLETED;
      order.deliveredAt = now;
      order.completedAt = now;
      if (order.paymentMethod === PaymentMethod.CASH) {
        order.paymentStatus = PaymentStatus.PAID;
      }
      if (order.riderId) {
        const rider = await this.riderRepo.findOne({
          where: { id: order.riderId },
        });
        if (rider) {
          rider.isAvailable = true;
          rider.totalDeliveries += 1;
          await this.riderRepo.save(rider);
        }
      }
    } else if (deliveryStatus === DeliveryStatus.FAILED && order.riderId) {
      const rider = await this.riderRepo.findOne({ where: { id: order.riderId } });
      if (rider) {
        rider.isAvailable = true;
        await this.riderRepo.save(rider);
      }
    }

    await this.orderRepo.save(order);
    return this.findOne(orderId);
  }

  /**
   * Live Order Tracking + Customer & Restaurant Location (Instructor Note #1 & Maps)
   */
  async getOrderTracking(orderId: number) {
    const order = await this.findOne(orderId);
    const restaurantLat = Number(
      this.configService.get<string>('RESTAURANT_LAT', '33.6362'),
    );
    const restaurantLng = Number(
      this.configService.get<string>('RESTAURANT_LNG', '73.0714'),
    );
    const restaurantAddress = this.configService.get<string>(
      'RESTAURANT_ADDRESS',
      '123 Food Street, Satellite Town, Rawalpindi, Punjab, Pakistan',
    );

    const directionsUrl =
      order.deliveryLat && order.deliveryLng
        ? `https://www.google.com/maps/dir/?api=1&origin=${restaurantLat},${restaurantLng}&destination=${order.deliveryLat},${order.deliveryLng}`
        : `https://www.google.com/maps/search/?api=1&query=${restaurantLat},${restaurantLng}`;

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      deliveryStatus: order.deliveryStatus,
      paymentStatus: order.paymentStatus,
      rejectionReason: order.rejectionReason,
      timeline: {
        placedAt: order.createdAt,
        acceptedAt: order.acceptedAt,
        preparingAt: order.preparingAt,
        readyAt: order.readyAt,
        completedAt: order.completedAt,
        deliveredAt: order.deliveredAt,
      },
      restaurantLocation: {
        address: restaurantAddress,
        lat: restaurantLat,
        lng: restaurantLng,
      },
      customerLocation: {
        address: order.deliveryAddress,
        lat: order.deliveryLat,
        lng: order.deliveryLng,
      },
      rider: order.rider
        ? {
            id: order.rider.id,
            name: order.rider.user?.name,
            phone: order.rider.user?.phone,
            vehicleType: order.rider.vehicleType,
            vehicleNumber: order.rider.vehicleNumber,
            currentLat: order.rider.currentLat,
            currentLng: order.rider.currentLng,
          }
        : null,
      directionsUrl,
    };
  }

  /**
   * Re-order past order with current authoritative menu prices (Instructor Note #1)
   */
  async reorder(orderId: number, actor?: AuthUser | null) {
    const original = await this.findOne(orderId);
    if (!original.items || original.items.length === 0) {
      throw new BadRequestException('Original order has no items to re-order');
    }

    return this.create(
      {
        items: original.items.map((item) => ({
          menuItemId: item.menuItemId,
          quantity: item.quantity,
        })),
        source: original.source,
        paymentMethod: original.paymentMethod,
        customerName: original.customerName ?? undefined,
        customerPhone: original.customerPhone ?? undefined,
        deliveryAddress: original.deliveryAddress ?? undefined,
        deliveryLat: original.deliveryLat ?? undefined,
        deliveryLng: original.deliveryLng ?? undefined,
        notes: `Re-order of ${original.orderNumber}`,
      },
      actor,
    );
  }

  /**
   * Builds a prefilled WhatsApp click-to-chat URL with server-calculated totals (FR-03)
   */
  async buildWhatsappHandoff(dto: WhatsappHandoffDto) {
    let subtotal = 0;
    const lines: string[] = [];

    for (const item of dto.items) {
      const menuItem = await this.menuItemRepo.findOne({
        where: { id: item.menuItemId },
      });
      if (!menuItem || !menuItem.isAvailable) {
        throw new BadRequestException(
          `Menu item #${item.menuItemId} is unavailable`,
        );
      }
      const lineTotal = Number(menuItem.price) * item.quantity;
      subtotal += lineTotal;
      lines.push(
        `- ${item.quantity}x ${menuItem.name} (PKR ${lineTotal.toFixed(0)})`,
      );
    }

    const phone = this.configService.get<string>(
      'WHATSAPP_BUSINESS_PHONE',
      '923001234567',
    );
    const message = [
      `Hello ServeStack! I would like to place an order:`,
      ...lines,
      `Subtotal: PKR ${subtotal.toFixed(0)}`,
      `Total: PKR ${subtotal.toFixed(0)}`,
      dto.customerName ? `Name: ${dto.customerName}` : null,
      dto.deliveryAddress ? `Address: ${dto.deliveryAddress}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    return {
      subtotal: Number(subtotal.toFixed(2)),
      total: Number(subtotal.toFixed(2)),
      message,
      whatsappUrl: `https://wa.me/${phone}?text=${encodeURIComponent(message)}`,
    };
  }

  async getRiderDeliveries(riderUserId: number) {
    const rider = await this.riderRepo.findOne({
      where: { userId: riderUserId },
    });
    if (!rider) {
      throw new NotFoundException('Rider profile not found for this account');
    }
    return this.findAll({ riderId: rider.id });
  }

  /**
   * Cancels the order instead of physically deleting to protect transaction audit history (Section 5.2).
   */
  async remove(id: number) {
    const order = await this.findOne(id);
    if (order.status === OrderStatus.COMPLETED) {
      throw new BadRequestException(
        'Completed orders cannot be deleted or cancelled directly to preserve financial history',
      );
    }
    order.status = OrderStatus.CANCELLED;
    await this.orderRepo.save(order);
    return {
      message: `Order #${id} (${order.orderNumber}) has been cancelled`,
      order,
    };
  }

  // ---- OrderItems standalone CRUD (Proposal Section 7.2) ----

  findAllOrderItems(orderId?: number) {
    return this.orderItemRepo.find({
      where: orderId ? { orderId } : {},
      relations: ['menuItem', 'order'],
      order: { id: 'DESC' },
    });
  }

  async createOrderItem(dto: CreateOrderItemStandaloneDto) {
    const order = await this.findOne(dto.orderId);
    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException('Can only add items to a PENDING order');
    }
    const menuItem = await this.menuItemRepo.findOne({
      where: { id: dto.menuItemId },
    });
    if (!menuItem || !menuItem.isAvailable) {
      throw new BadRequestException(`Menu item #${dto.menuItemId} is unavailable`);
    }

    const unitPrice = Number(menuItem.price);
    const lineTotal = Number((unitPrice * dto.quantity).toFixed(2));
    const created = this.orderItemRepo.create({
      orderId: order.id,
      menuItemId: menuItem.id,
      quantity: dto.quantity,
      unitPrice,
      lineTotal,
    });
    const saved = await this.orderItemRepo.save(created);
    await this.recalculateOrderTotals(order.id);
    return saved;
  }

  async updateOrderItem(id: number, dto: UpdateOrderItemStandaloneDto) {
    const item = await this.orderItemRepo.findOne({
      where: { id },
      relations: ['order'],
    });
    if (!item) {
      throw new NotFoundException(`Order item #${id} not found`);
    }
    if (item.order.status !== OrderStatus.PENDING) {
      throw new BadRequestException('Can only modify items on a PENDING order');
    }
    item.quantity = dto.quantity;
    item.lineTotal = Number((Number(item.unitPrice) * dto.quantity).toFixed(2));
    const saved = await this.orderItemRepo.save(item);
    await this.recalculateOrderTotals(item.orderId);
    return saved;
  }

  async removeOrderItem(id: number) {
    const item = await this.orderItemRepo.findOne({
      where: { id },
      relations: ['order'],
    });
    if (!item) {
      throw new NotFoundException(`Order item #${id} not found`);
    }
    if (item.order.status !== OrderStatus.PENDING) {
      throw new BadRequestException('Can only remove items from a PENDING order');
    }
    const orderId = item.orderId;
    await this.orderItemRepo.remove(item);
    await this.recalculateOrderTotals(orderId);
    return { message: `Order item #${id} removed and order total recalculated` };
  }

  private async recalculateOrderTotals(orderId: number) {
    const order = await this.findOne(orderId);
    const subtotal = order.items.reduce(
      (sum, item) => sum + Number(item.lineTotal),
      0,
    );
    order.subtotal = Number(subtotal.toFixed(2));
    order.total = Number(
      Math.max(0, order.subtotal - Number(order.discount) + Number(order.tax)).toFixed(2),
    );
    await this.orderRepo.save(order);
  }
}
