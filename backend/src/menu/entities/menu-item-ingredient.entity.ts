import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { MenuItem } from './menu-item.entity';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';

@Entity('menu_item_ingredients')
export class MenuItemIngredient {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'menu_item_id' })
  menuItemId: number;

  @ManyToOne(() => MenuItem, (item) => item.ingredients, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'menu_item_id' })
  menuItem: MenuItem;

  @Column({ name: 'inventory_item_id' })
  inventoryItemId: number;

  @ManyToOne(() => InventoryItem, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'inventory_item_id' })
  inventoryItem: InventoryItem;

  @Column({
    name: 'quantity_required',
    type: 'decimal',
    precision: 10,
    scale: 2,
  })
  quantityRequired: number;
}
