import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { RiderProfile } from '../riders/entities/rider-profile.entity';
import { PromotionsModule } from '../promotions/promotions.module';
import { InventoryModule } from '../inventory/inventory.module';
import { OrdersService } from './orders.service';
import { OrdersController } from './orders.controller';
import { OrderItemsController } from './order-items.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Order, OrderItem, MenuItem, RiderProfile]),
    PromotionsModule,
    InventoryModule,
  ],
  controllers: [OrdersController, OrderItemsController],
  providers: [OrdersService],
  exports: [OrdersService, TypeOrmModule],
})
export class OrdersModule {}
