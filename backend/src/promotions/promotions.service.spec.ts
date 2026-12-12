import { PromotionsService } from './promotions.service';
import { DiscountType } from '../common/enums';
import { Promotion } from './entities/promotion.entity';

describe('PromotionsService', () => {
  let service: PromotionsService;

  beforeEach(() => {
    service = new PromotionsService({} as any);
  });

  it('calculates percentage discount accurately', () => {
    const promo = {
      discountType: DiscountType.PERCENTAGE,
      discountValue: 20,
    } as Promotion;

    expect(service.calculateDiscount(promo, 1000)).toBe(200);
  });

  it('caps fixed discount so total never goes negative', () => {
    const promo = {
      discountType: DiscountType.FIXED,
      discountValue: 500,
    } as Promotion;

    expect(service.calculateDiscount(promo, 300)).toBe(300);
  });
});
