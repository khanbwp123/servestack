import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { Order } from '../orders/entities/order.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { Review } from '../reviews/entities/review.entity';
import { OrderStatus, SentimentLabel } from '../common/enums';

@Injectable()
export class RecommendationsService {
  constructor(
    @InjectRepository(MenuItem)
    private readonly menuItemRepo: Repository<MenuItem>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(Review)
    private readonly reviewRepo: Repository<Review>,
  ) {}

  /**
   * Personalized Product Recommendations (Instructor Note #4):
   * Combines:
   * 1. Order-based signals: user's preferred categories, repeat favorites, and item co-occurrence
   *    (items frequently bought together with items the customer ordered).
   * 2. Review & pre-trained BERT sentiment signals: average rating + positive sentiment score.
   * 3. Global popularity fallback for guest / first-time users.
   */
  async getPersonalized(userId?: number | null, limit = 6) {
    const availableItems = await this.menuItemRepo.find({
      where: { isAvailable: true },
      relations: ['category'],
    });

    const reviews = await this.reviewRepo.find();
    const orderItems = await this.orderItemRepo
      .createQueryBuilder('oi')
      .innerJoin('oi.order', 'o')
      .where('o.status NOT IN (:...excluded)', {
        excluded: [OrderStatus.CANCELLED, OrderStatus.REJECTED],
      })
      .select(['oi.orderId', 'oi.menuItemId', 'oi.quantity'])
      .getMany();

    // Aggregate reviews & BERT sentiment per menuItemId
    const reviewStats = new Map<
      number,
      { sumRating: number; count: number; sumSentiment: number; positiveCount: number }
    >();
    for (const r of reviews) {
      const curr = reviewStats.get(r.menuItemId) ?? {
        sumRating: 0,
        count: 0,
        sumSentiment: 0,
        positiveCount: 0,
      };
      curr.sumRating += r.rating;
      curr.count += 1;
      curr.sumSentiment += Number(r.sentimentScore ?? 0.5);
      if (r.sentimentLabel === SentimentLabel.POSITIVE) curr.positiveCount += 1;
      reviewStats.set(r.menuItemId, curr);
    }

    // Global order counts + order co-occurrence map
    const popularity = new Map<number, number>();
    const orderBaskets = new Map<number, Set<number>>();
    for (const oi of orderItems) {
      popularity.set(
        oi.menuItemId,
        (popularity.get(oi.menuItemId) ?? 0) + oi.quantity,
      );
      if (!orderBaskets.has(oi.orderId)) {
        orderBaskets.set(oi.orderId, new Set());
      }
      orderBaskets.get(oi.orderId)!.add(oi.menuItemId);
    }

    // User-specific order history
    const userOrderedItemIds = new Set<number>();
    const userPreferredCategories = new Map<number, number>();
    const coOccurrenceBoost = new Map<number, number>();

    if (userId) {
      const userOrders = await this.orderRepo.find({
        where: { customerId: userId },
        relations: ['items', 'items.menuItem'],
      });

      for (const order of userOrders) {
        if (
          order.status === OrderStatus.CANCELLED ||
          order.status === OrderStatus.REJECTED
        ) {
          continue;
        }
        for (const item of order.items) {
          userOrderedItemIds.add(item.menuItemId);
          const catId = item.menuItem?.categoryId;
          if (catId) {
            userPreferredCategories.set(
              catId,
              (userPreferredCategories.get(catId) ?? 0) + item.quantity,
            );
          }
        }
      }

      // Items frequently ordered alongside user's past items
      for (const basket of orderBaskets.values()) {
        let overlap = false;
        for (const id of userOrderedItemIds) {
          if (basket.has(id)) {
            overlap = true;
            break;
          }
        }
        if (overlap) {
          for (const candidateId of basket) {
            if (!userOrderedItemIds.has(candidateId)) {
              coOccurrenceBoost.set(
                candidateId,
                (coOccurrenceBoost.get(candidateId) ?? 0) + 1,
              );
            }
          }
        }
      }
    }

    const maxPop = Math.max(1, ...Array.from(popularity.values()));

    const scored = availableItems.map((item) => {
      const rStat = reviewStats.get(item.id);
      const avgRating = rStat ? rStat.sumRating / rStat.count : 3.5;
      const avgSentiment = rStat ? rStat.sumSentiment / rStat.count : 0.6;
      const popScore = (popularity.get(item.id) ?? 0) / maxPop;

      const reasons: string[] = [];
      let score =
        (avgRating / 5) * 0.35 + avgSentiment * 0.25 + popScore * 0.2;

      if (rStat && avgSentiment >= 0.65) {
        reasons.push(`Highly rated (${avgRating.toFixed(1)}★ positive BERT sentiment)`);
      }
      if (popScore >= 0.5) {
        reasons.push('Customer favorite');
      }

      if (userId) {
        const coCount = coOccurrenceBoost.get(item.id) ?? 0;
        if (coCount > 0) {
          score += Math.min(0.25, coCount * 0.1);
          reasons.push('Frequently ordered with your previous picks');
        }
        const catAffinity = userPreferredCategories.get(item.categoryId) ?? 0;
        if (catAffinity > 0) {
          score += 0.15;
          reasons.push(`Matches your favorite category (${item.category?.name})`);
        }
        if (userOrderedItemIds.has(item.id)) {
          score += 0.05;
          reasons.push('Ready to re-order');
        }
      } else if (item.isFeatured) {
        score += 0.1;
        reasons.push('Featured special');
      }

      if (reasons.length === 0) {
        reasons.push('Popular on ServeStack');
      }

      return {
        menuItem: {
          ...item,
          price: Number(item.price),
        },
        recommendationScore: Number(score.toFixed(3)),
        averageRating: Number(avgRating.toFixed(2)),
        reviewCount: rStat?.count ?? 0,
        sentimentScore: Number(avgSentiment.toFixed(3)),
        totalUnitsOrdered: popularity.get(item.id) ?? 0,
        reasons,
      };
    });

    scored.sort((a, b) => b.recommendationScore - a.recommendationScore);

    return {
      personalizedForUserId: userId ?? null,
      strategy: userId
        ? 'hybrid-order-history-and-bert-sentiment'
        : 'popularity-and-bert-sentiment',
      recommendations: scored.slice(0, limit),
    };
  }
}
