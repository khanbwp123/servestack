import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { Promotion } from './entities/promotion.entity';
import { CreatePromotionDto, UpdatePromotionDto } from './dto/promotion.dto';
import { DiscountType } from '../common/enums';

@Injectable()
export class PromotionsService {
  constructor(
    @InjectRepository(Promotion)
    private readonly promoRepo: Repository<Promotion>,
  ) {}

  async create(dto: CreatePromotionDto): Promise<Promotion> {
    this.validatePromoRules(
      dto.discountType,
      dto.discountValue,
      new Date(dto.startsAt),
      new Date(dto.endsAt),
    );

    const promo = this.promoRepo.create({
      title: dto.title.trim(),
      code: dto.code ? dto.code.trim().toUpperCase() : null,
      description: dto.description ?? null,
      discountType: dto.discountType,
      discountValue: dto.discountValue,
      minOrderAmount: dto.minOrderAmount ?? 0,
      startsAt: new Date(dto.startsAt),
      endsAt: new Date(dto.endsAt),
      isActive: dto.isActive ?? true,
    });

    return this.promoRepo.save(promo);
  }

  findAll(activeCurrentOnly = false): Promise<Promotion[]> {
    if (activeCurrentOnly) {
      const now = new Date();
      return this.promoRepo.find({
        where: {
          isActive: true,
          startsAt: LessThanOrEqual(now),
          endsAt: MoreThanOrEqual(now),
        },
        order: { endsAt: 'ASC' },
      });
    }
    return this.promoRepo.find({ order: { createdAt: 'DESC' } });
  }

  async findOne(id: number): Promise<Promotion> {
    const promo = await this.promoRepo.findOne({ where: { id } });
    if (!promo) {
      throw new NotFoundException(`Promotion #${id} not found`);
    }
    return promo;
  }

  async findValidByCode(code: string, subtotal: number): Promise<Promotion> {
    const now = new Date();
    const promo = await this.promoRepo.findOne({
      where: { code: code.trim().toUpperCase() },
    });
    if (!promo || !promo.isActive) {
      throw new BadRequestException('Promotion code is invalid or inactive');
    }
    if (now < promo.startsAt || now > promo.endsAt) {
      throw new BadRequestException('Promotion has expired or is not active yet');
    }
    if (subtotal < Number(promo.minOrderAmount)) {
      throw new BadRequestException(
        `Minimum order amount for this promotion is PKR ${promo.minOrderAmount}`,
      );
    }
    return promo;
  }

  calculateDiscount(promo: Promotion, subtotal: number): number {
    const val = Number(promo.discountValue);
    if (promo.discountType === DiscountType.PERCENTAGE) {
      return Number(Math.min(subtotal, (subtotal * val) / 100).toFixed(2));
    }
    return Number(Math.min(subtotal, val).toFixed(2));
  }

  async update(id: number, dto: UpdatePromotionDto): Promise<Promotion> {
    const promo = await this.findOne(id);
    const nextType = dto.discountType ?? promo.discountType;
    const nextValue = dto.discountValue ?? Number(promo.discountValue);
    const nextStart = dto.startsAt ? new Date(dto.startsAt) : promo.startsAt;
    const nextEnd = dto.endsAt ? new Date(dto.endsAt) : promo.endsAt;

    this.validatePromoRules(nextType, nextValue, nextStart, nextEnd);

    Object.assign(promo, {
      ...dto,
      code: dto.code !== undefined ? dto.code.trim().toUpperCase() : promo.code,
      startsAt: nextStart,
      endsAt: nextEnd,
    });

    return this.promoRepo.save(promo);
  }

  async remove(id: number) {
    const promo = await this.findOne(id);
    promo.isActive = false;
    await this.promoRepo.save(promo);
    return { message: `Promotion #${id} deactivated`, promotion: promo };
  }

  private validatePromoRules(
    type: DiscountType,
    value: number,
    startsAt: Date,
    endsAt: Date,
  ) {
    if (endsAt <= startsAt) {
      throw new BadRequestException('Promotion end date must be after start date');
    }
    if (type === DiscountType.PERCENTAGE && (value <= 0 || value > 100)) {
      throw new BadRequestException('Percentage discount must be between 1 and 100');
    }
    if (type === DiscountType.FIXED && value <= 0) {
      throw new BadRequestException('Fixed discount must be positive');
    }
  }
}
