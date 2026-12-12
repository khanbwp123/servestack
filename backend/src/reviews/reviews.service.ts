import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Review } from './entities/review.entity';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { CreateReviewDto, UpdateReviewDto } from './dto/review.dto';
import { BertSentimentService } from './bert-sentiment.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { SentimentLabel } from '../common/enums';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review)
    private readonly reviewRepo: Repository<Review>,
    @InjectRepository(MenuItem)
    private readonly menuItemRepo: Repository<MenuItem>,
    private readonly bertSentimentService: BertSentimentService,
  ) {}

  async create(dto: CreateReviewDto, user?: AuthUser | null): Promise<Review> {
    const menuItem = await this.menuItemRepo.findOne({
      where: { id: dto.menuItemId },
    });
    if (!menuItem) {
      throw new NotFoundException(`Menu item #${dto.menuItemId} not found`);
    }

    const sentiment = await this.bertSentimentService.analyze(
      dto.comment,
      dto.rating,
    );

    const review = this.reviewRepo.create({
      userId: user?.id ?? null,
      reviewerName: dto.reviewerName ?? user?.name ?? 'Guest Customer',
      menuItemId: dto.menuItemId,
      orderId: dto.orderId ?? null,
      rating: dto.rating,
      comment: dto.comment.trim(),
      sentimentLabel: sentiment.label,
      sentimentScore: sentiment.score,
      sentimentModel: sentiment.model,
    });

    return this.reviewRepo.save(review);
  }

  findAll(menuItemId?: number) {
    return this.reviewRepo.find({
      where: menuItemId ? { menuItemId } : {},
      relations: ['menuItem', 'user'],
      order: { createdAt: 'DESC' },
    });
  }

  async getMenuItemSummary(menuItemId: number) {
    const reviews = await this.reviewRepo.find({
      where: { menuItemId },
      order: { createdAt: 'DESC' },
    });

    const totalReviews = reviews.length;
    const averageRating =
      totalReviews > 0
        ? Number(
            (
              reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews
            ).toFixed(2),
          )
        : 0;

    const sentimentBreakdown = {
      [SentimentLabel.POSITIVE]: reviews.filter(
        (r) => r.sentimentLabel === SentimentLabel.POSITIVE,
      ).length,
      [SentimentLabel.NEUTRAL]: reviews.filter(
        (r) => r.sentimentLabel === SentimentLabel.NEUTRAL,
      ).length,
      [SentimentLabel.NEGATIVE]: reviews.filter(
        (r) => r.sentimentLabel === SentimentLabel.NEGATIVE,
      ).length,
    };

    return {
      menuItemId,
      totalReviews,
      averageRating,
      sentimentBreakdown,
      reviews,
    };
  }

  async update(id: number, dto: UpdateReviewDto): Promise<Review> {
    const review = await this.reviewRepo.findOne({ where: { id } });
    if (!review) {
      throw new NotFoundException(`Review #${id} not found`);
    }

    if (dto.rating !== undefined) review.rating = dto.rating;
    if (dto.comment !== undefined) review.comment = dto.comment.trim();

    const sentiment = await this.bertSentimentService.analyze(
      review.comment,
      review.rating,
    );
    review.sentimentLabel = sentiment.label;
    review.sentimentScore = sentiment.score;
    review.sentimentModel = sentiment.model;

    return this.reviewRepo.save(review);
  }

  async remove(id: number) {
    const review = await this.reviewRepo.findOne({ where: { id } });
    if (!review) {
      throw new NotFoundException(`Review #${id} not found`);
    }
    await this.reviewRepo.remove(review);
    return { message: `Review #${id} deleted` };
  }
}
