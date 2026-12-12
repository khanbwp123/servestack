import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Review } from './entities/review.entity';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { BertSentimentService } from './bert-sentiment.service';
import { ReviewsService } from './reviews.service';
import { ReviewsController } from './reviews.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Review, MenuItem])],
  controllers: [ReviewsController],
  providers: [BertSentimentService, ReviewsService],
  exports: [BertSentimentService, ReviewsService, TypeOrmModule],
})
export class ReviewsModule {}
