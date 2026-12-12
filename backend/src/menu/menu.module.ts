import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from './entities/category.entity';
import { MenuItem } from './entities/menu-item.entity';
import { MenuItemIngredient } from './entities/menu-item-ingredient.entity';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';
import { MenuService } from './menu.service';
import { CategoriesController } from './categories.controller';
import { MenuItemsController } from './menu-items.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Category,
      MenuItem,
      MenuItemIngredient,
      InventoryItem,
    ]),
  ],
  controllers: [CategoriesController, MenuItemsController],
  providers: [MenuService],
  exports: [MenuService, TypeOrmModule],
})
export class MenuModule {}
