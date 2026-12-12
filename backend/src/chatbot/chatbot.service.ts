import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { ChatMessage } from './entities/chat-message.entity';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { Order } from '../orders/entities/order.entity';
import { Promotion } from '../promotions/entities/promotion.entity';
import { RecommendationsService } from '../recommendations/recommendations.service';
import { SendChatMessageDto } from './dto/chatbot.dto';
import { AuthUser } from '../common/decorators/current-user.decorator';

@Injectable()
export class ChatbotService {
  constructor(
    private readonly configService: ConfigService,
    private readonly recommendationsService: RecommendationsService,
    @InjectRepository(ChatMessage)
    private readonly chatRepo: Repository<ChatMessage>,
    @InjectRepository(MenuItem)
    private readonly menuItemRepo: Repository<MenuItem>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Promotion)
    private readonly promoRepo: Repository<Promotion>,
  ) {}

  /**
   * In-App Chatbot (Instructor Note on 4.1):
   * Handles menu inquiries, price filters, order status tracking, deals/promotions,
   * personalized recommendations, store location/directions, and WhatsApp order handoff.
   */
  async handleMessage(dto: SendChatMessageDto, user?: AuthUser | null) {
    const sessionId =
      dto.sessionId?.trim() || `sess_${user?.id ?? 'guest'}_${Date.now()}`;
    const text = dto.message.trim();
    const lower = text.toLowerCase();

    await this.chatRepo.save(
      this.chatRepo.create({
        sessionId,
        userId: user?.id ?? null,
        sender: 'user',
        message: text,
      }),
    );

    let intent = 'general_help';
    let reply = '';
    let data: any = null;

    // 1. Track order by ORD-... or order #id
    const orderNumberMatch = text.match(/ORD-[A-Z0-9-]+/i);
    const orderIdMatch = lower.match(/track\s*(?:order\s*)?#?(\d+)/i);
    if (orderNumberMatch || orderIdMatch || lower.includes('track')) {
      intent = 'order_tracking';
      let order: Order | null = null;
      if (orderNumberMatch) {
        order = await this.orderRepo.findOne({
          where: { orderNumber: orderNumberMatch[0].toUpperCase() },
          relations: ['rider', 'rider.user'],
        });
      } else if (orderIdMatch) {
        order = await this.orderRepo.findOne({
          where: { id: parseInt(orderIdMatch[1], 10) },
          relations: ['rider', 'rider.user'],
        });
      } else if (user?.id) {
        order = await this.orderRepo.findOne({
          where: { customerId: user.id },
          relations: ['rider', 'rider.user'],
          order: { createdAt: 'DESC' },
        });
      }

      if (order) {
        reply = `Order ${order.orderNumber} is currently ${order.status} (Delivery: ${order.deliveryStatus}, Total: PKR ${Number(order.total).toFixed(0)}).${
          order.rider?.user?.name
            ? ` Assigned Rider: ${order.rider.user.name}.`
            : ''
        }`;
        data = {
          orderId: order.id,
          orderNumber: order.orderNumber,
          status: order.status,
          deliveryStatus: order.deliveryStatus,
          total: Number(order.total),
        };
      } else {
        reply =
          'Please share your Order Number (e.g. ORD-1001) or log in so I can look up your latest order status.';
      }
    }
    // 2. Promotions / Deals
    else if (
      lower.includes('deal') ||
      lower.includes('promo') ||
      lower.includes('discount') ||
      lower.includes('offer')
    ) {
      intent = 'promotions';
      const now = new Date();
      const promos = await this.promoRepo.find({
        where: {
          isActive: true,
          startsAt: LessThanOrEqual(now),
          endsAt: MoreThanOrEqual(now),
        },
      });
      if (promos.length > 0) {
        reply =
          'Here are our active deals right now:\n' +
          promos
            .map(
              (p) =>
                `• ${p.title}${p.code ? ` (Code: ${p.code})` : ''} — ${p.discountValue}${p.discountType === 'PERCENTAGE' ? '%' : ' PKR'} off`,
            )
            .join('\n');
        data = promos;
      } else {
        reply = 'There are no active promo codes at the moment, check back soon!';
      }
    }
    // 3. Location / Directions / Maps
    else if (
      lower.includes('location') ||
      lower.includes('address') ||
      lower.includes('where') ||
      lower.includes('map') ||
      lower.includes('direction')
    ) {
      intent = 'location';
      const address = this.configService.get<string>(
        'RESTAURANT_ADDRESS',
        '123 Food Street, Satellite Town, Rawalpindi, Punjab, Pakistan',
      );
      const lat = this.configService.get<string>('RESTAURANT_LAT', '33.6362');
      const lng = this.configService.get<string>('RESTAURANT_LNG', '73.0714');
      const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
      reply = `ServeStack is located at ${address}. You can open directions here: ${mapsUrl}`;
      data = { address, lat: Number(lat), lng: Number(lng), mapsUrl };
    }
    // 4. Personalized Recommendations
    else if (
      lower.includes('recommend') ||
      lower.includes('suggest') ||
      lower.includes('best') ||
      lower.includes('popular')
    ) {
      intent = 'recommendations';
      const rec = await this.recommendationsService.getPersonalized(user?.id, 4);
      reply =
        'Here are my top recommendations for you:\n' +
        rec.recommendations
          .map(
            (r) =>
              `• ${r.menuItem.name} — PKR ${r.menuItem.price} (${r.reasons[0]})`,
          )
          .join('\n');
      data = rec.recommendations;
    }
    // 5. Menu search / price inquiry
    else if (
      lower.includes('menu') ||
      lower.includes('burger') ||
      lower.includes('pizza') ||
      lower.includes('fries') ||
      lower.includes('drink') ||
      lower.includes('price') ||
      lower.includes('order') ||
      lower.includes('under')
    ) {
      intent = 'menu_search';
      const allItems = await this.menuItemRepo.find({
        where: { isAvailable: true },
        relations: ['category'],
        order: { price: 'ASC' },
      });

      const priceCapMatch = lower.match(/under\s+(\d+)/);
      const priceCap = priceCapMatch ? parseInt(priceCapMatch[1], 10) : null;

      let matched = allItems.filter((item) => {
        const matchesKeyword =
          lower.includes(item.name.toLowerCase()) ||
          (item.category && lower.includes(item.category.name.toLowerCase())) ||
          item.name
            .toLowerCase()
            .split(' ')
            .some((w) => w.length > 3 && lower.includes(w));
        const matchesPrice = priceCap ? Number(item.price) <= priceCap : true;
        return priceCap
          ? matchesPrice && (matchesKeyword || lower.includes('menu') || lower.includes('food'))
          : matchesKeyword;
      });

      if (matched.length === 0) {
        matched = priceCap
          ? allItems.filter((i) => Number(i.price) <= priceCap)
          : allItems.slice(0, 6);
      }

      reply =
        matched.length > 0
          ? 'Here are matching available items from our menu:\n' +
            matched
              .slice(0, 6)
              .map((i) => `• ${i.name} — PKR ${Number(i.price).toFixed(0)}`)
              .join('\n') +
            '\nYou can add any of these to your cart or place an order directly!'
          : 'Sorry, I could not find any available items matching that criteria.';
      data = matched.slice(0, 6).map((i) => ({
        id: i.id,
        name: i.name,
        price: Number(i.price),
        category: i.category?.name,
      }));
    } else {
      reply =
        'Hi! I am the ServeStack Assistant. You can ask me to:\n• Browse the menu or filter items (e.g., "burgers under 600")\n• Recommend top-rated dishes\n• Show active deals & promo codes\n• Track your order (e.g., "track ORD-1001")\n• Share restaurant location & Google Maps directions';
    }

    const botMsg = await this.chatRepo.save(
      this.chatRepo.create({
        sessionId,
        userId: user?.id ?? null,
        sender: 'bot',
        message: reply,
        intent,
      }),
    );

    return {
      sessionId,
      intent,
      reply: botMsg.message,
      data,
      timestamp: botMsg.createdAt,
    };
  }

  getHistory(sessionId: string) {
    return this.chatRepo.find({
      where: { sessionId },
      order: { createdAt: 'ASC' },
    });
  }
}
