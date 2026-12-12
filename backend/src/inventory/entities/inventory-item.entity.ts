import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Supplier } from '../../suppliers/entities/supplier.entity';

@Entity('inventory_items')
export class InventoryItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 150, unique: true })
  name: string;

  @Column({ length: 80, default: 'General' })
  category: string;

  @Column({
    name: 'quantity_on_hand',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  quantityOnHand: number;

  @Column({ length: 30 })
  unit: string;

  @Column({
    name: 'reorder_level',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 5,
  })
  reorderLevel: number;

  @Column({
    name: 'auto_reorder_qty',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 20,
  })
  autoReorderQty: number;

  @Column({
    name: 'unit_cost',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  unitCost: number;

  @Column({ name: 'auto_reorder_enabled', default: true })
  autoReorderEnabled: boolean;

  @Column({ name: 'preferred_supplier_id', nullable: true })
  preferredSupplierId: number | null;

  @ManyToOne(() => Supplier, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'preferred_supplier_id' })
  preferredSupplier: Supplier | null;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
