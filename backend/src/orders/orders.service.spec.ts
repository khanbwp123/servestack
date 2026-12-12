import { BadRequestException } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { OrderStatus } from '../common/enums';

describe('OrdersService (Status Transitions)', () => {
  let service: OrdersService;
  let mockOrderRepo: any;

  beforeEach(() => {
    mockOrderRepo = {
      findOne: jest.fn(),
      save: jest.fn(),
    };
    service = new OrdersService(
      {} as any,
      { get: (_k: string, d?: string) => d } as any,
      {} as any,
      {} as any,
      mockOrderRepo,
      {} as any,
      {} as any,
      {} as any,
    );
  });

  it('rejects invalid transition from COMPLETED to PENDING', async () => {
    mockOrderRepo.findOne.mockResolvedValue({
      id: 1,
      status: OrderStatus.COMPLETED,
    });

    await expect(
      service.updateStatus(1, OrderStatus.PENDING),
    ).rejects.toThrow(BadRequestException);
  });

  it('allows valid transition from PENDING to ACCEPTED and sets acceptedAt', async () => {
    const order: any = { id: 1, status: OrderStatus.PENDING, acceptedAt: null };
    mockOrderRepo.findOne.mockResolvedValue(order);
    mockOrderRepo.save.mockResolvedValue(order);

    await service.acceptOrder(1);
    expect(order.status).toBe(OrderStatus.ACCEPTED);
    expect(order.acceptedAt).toBeInstanceOf(Date);
  });
});
