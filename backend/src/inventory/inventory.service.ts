import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { InventoryItem } from './entities/inventory-item.entity';
import {
  AdjustStockDto,
  CreateInventoryItemDto,
  UpdateInventoryItemDto,
} from './dto/inventory.dto';
import { Supplier } from '../suppliers/entities/supplier.entity';
import { Purchase } from '../purchases/entities/purchase.entity';
import { PurchaseItem } from '../purchases/entities/purchase-item.entity';
import { PurchaseStatus } from '../common/enums';

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    @InjectRepository(Supplier)
    private readonly supplierRepo: Repository<Supplier>,
    @InjectRepository(Purchase)
    private readonly purchaseRepo: Repository<Purchase>,
    @InjectRepository(PurchaseItem)
    private readonly purchaseItemRepo: Repository<PurchaseItem>,
  ) {}

  async create(dto: CreateInventoryItemDto, userId?: number): Promise<any> {
    const existing = await this.inventoryRepo.findOne({
      where: { name: dto.name.trim() },
    });
    if (existing) {
      throw new ConflictException(`Inventory item "${dto.name}" already exists`);
    }

    if (dto.preferredSupplierId) {
      const supplier = await this.supplierRepo.findOne({
        where: { id: dto.preferredSupplierId },
      });
      if (!supplier) {
        throw new NotFoundException(
          `Supplier #${dto.preferredSupplierId} not found`,
        );
      }
    }

    const item = this.inventoryRepo.create({
      name: dto.name.trim(),
      category: dto.category?.trim() ?? 'General',
      quantityOnHand: dto.quantityOnHand,
      unit: dto.unit.trim(),
      reorderLevel: dto.reorderLevel ?? 5,
      autoReorderQty: dto.autoReorderQty ?? 20,
      unitCost: dto.unitCost ?? 0,
      autoReorderEnabled: dto.autoReorderEnabled ?? true,
      preferredSupplierId: dto.preferredSupplierId ?? null,
      isActive: true,
    });

    const saved = await this.inventoryRepo.save(item);
    const autoOrder = await this.checkAndTriggerAutoReorder(saved, userId);

    return {
      ...saved,
      isLowStock: Number(saved.quantityOnHand) < Number(saved.reorderLevel),
      autoReorderTriggered: Boolean(autoOrder),
      autoPurchaseId: autoOrder?.id ?? null,
    };
  }

  async findAll(filters?: { category?: string; lowStockOnly?: boolean }) {
    const items = await this.inventoryRepo.find({
      where: filters?.category ? { category: filters.category } : {},
      relations: ['preferredSupplier'],
      order: { name: 'ASC' },
    });

    const enriched = items.map((item) => ({
      ...item,
      quantityOnHand: Number(item.quantityOnHand),
      reorderLevel: Number(item.reorderLevel),
      autoReorderQty: Number(item.autoReorderQty),
      unitCost: Number(item.unitCost),
      isLowStock: Number(item.quantityOnHand) < Number(item.reorderLevel),
      stockValue: Number(
        (Number(item.quantityOnHand) * Number(item.unitCost)).toFixed(2),
      ),
    }));

    if (filters?.lowStockOnly) {
      return enriched.filter((i) => i.isLowStock && i.isActive);
    }
    return enriched;
  }

  async findLowStock() {
    return this.findAll({ lowStockOnly: true });
  }

  async findOne(id: number): Promise<InventoryItem> {
    const item = await this.inventoryRepo.findOne({
      where: { id },
      relations: ['preferredSupplier'],
    });
    if (!item) {
      throw new NotFoundException(`Inventory item #${id} not found`);
    }
    return item;
  }

  async update(
    id: number,
    dto: UpdateInventoryItemDto,
    userId?: number,
  ): Promise<any> {
    const item = await this.findOne(id);
    Object.assign(item, dto);
    const saved = await this.inventoryRepo.save(item);
    const autoOrder = await this.checkAndTriggerAutoReorder(saved, userId);

    return {
      ...saved,
      isLowStock: Number(saved.quantityOnHand) < Number(saved.reorderLevel),
      autoReorderTriggered: Boolean(autoOrder),
      autoPurchaseId: autoOrder?.id ?? null,
    };
  }

  async adjustStock(id: number, dto: AdjustStockDto, userId?: number) {
    const item = await this.findOne(id);
    const nextQty = Number(item.quantityOnHand) + Number(dto.delta);

    if (nextQty < 0) {
      throw new BadRequestException(
        `Insufficient stock for "${item.name}". Available: ${item.quantityOnHand} ${item.unit}`,
      );
    }

    item.quantityOnHand = Number(nextQty.toFixed(2));
    const saved = await this.inventoryRepo.save(item);
    const autoOrder = await this.checkAndTriggerAutoReorder(saved, userId);

    return {
      item: {
        ...saved,
        quantityOnHand: Number(saved.quantityOnHand),
        isLowStock: Number(saved.quantityOnHand) < Number(saved.reorderLevel),
      },
      adjustment: dto.delta,
      reason: dto.reason ?? null,
      autoReorderTriggered: Boolean(autoOrder),
      autoPurchase: autoOrder,
    };
  }

  async remove(id: number) {
    const item = await this.findOne(id);
    item.isActive = false;
    await this.inventoryRepo.save(item);
    return {
      message: `Inventory item #${id} deactivated to preserve purchase records`,
      item,
    };
  }

  /**
   * Auto-Order Inventory Engine (Instructor Requirement #2):
   * Whenever an active item's quantityOnHand drops below reorderLevel (default < 5),
   * automatically generates an AUTO_ORDERED Purchase for the preferred supplier
   * unless an open AUTO_ORDERED purchase already exists for that item.
   */
  async checkAndTriggerAutoReorder(
    item: InventoryItem,
    userId?: number | null,
    manager?: EntityManager,
  ): Promise<Purchase | null> {
    if (!item.isActive || !item.autoReorderEnabled) {
      return null;
    }

    const qty = Number(item.quantityOnHand);
    const threshold = Number(item.reorderLevel ?? 5);
    if (qty >= threshold) {
      return null;
    }

    const purchaseRepo = manager
      ? manager.getRepository(Purchase)
      : this.purchaseRepo;
    const purchaseItemRepo = manager
      ? manager.getRepository(PurchaseItem)
      : this.purchaseItemRepo;
    const supplierRepo = manager
      ? manager.getRepository(Supplier)
      : this.supplierRepo;

    const existingOpen = await purchaseItemRepo
      .createQueryBuilder('pi')
      .innerJoin('pi.purchase', 'p')
      .where('pi.inventoryItemId = :itemId', { itemId: item.id })
      .andWhere('p.status IN (:...statuses)', {
        statuses: [PurchaseStatus.AUTO_ORDERED, PurchaseStatus.PENDING],
      })
      .getOne();

    if (existingOpen) {
      return null;
    }

    let supplierId = item.preferredSupplierId;
    if (!supplierId) {
      const fallbackSupplier = await supplierRepo.findOne({
        where: { isActive: true },
        order: { id: 'ASC' },
      });
      if (!fallbackSupplier) {
        this.logger.warn(
          `Low stock on "${item.name}" (${qty} < ${threshold}), but no active supplier exists for auto-reorder.`,
        );
        return null;
      }
      supplierId = fallbackSupplier.id;
    }

    const orderQty = Number(item.autoReorderQty || 20);
    const unitCost = Number(item.unitCost || 100);
    const lineTotal = Number((orderQty * unitCost).toFixed(2));

    const purchase = purchaseRepo.create({
      supplierId,
      createdById: userId ?? null,
      purchaseDate: new Date(),
      totalCost: lineTotal,
      status: PurchaseStatus.AUTO_ORDERED,
      isAutoGenerated: true,
      notes: `Auto-reorder triggered: "${item.name}" stock (${qty} ${item.unit}) fell below threshold (${threshold} ${item.unit}).`,
    });

    const savedPurchase = await purchaseRepo.save(purchase);
    const line = purchaseItemRepo.create({
      purchaseId: savedPurchase.id,
      inventoryItemId: item.id,
      quantity: orderQty,
      unitCost,
      lineTotal,
    });
    await purchaseItemRepo.save(line);

    this.logger.log(
      `Auto-reorder Purchase #${savedPurchase.id} created for "${item.name}" (${orderQty} ${item.unit})`,
    );

    return purchaseRepo.findOne({
      where: { id: savedPurchase.id },
      relations: ['supplier', 'items', 'items.inventoryItem'],
    });
  }

  /**
   * Scans all active inventory items and creates auto-reorders for every item below threshold.
   */
  async runAutoReorderSweep(userId?: number) {
    const items = await this.inventoryRepo.find({
      where: { isActive: true, autoReorderEnabled: true },
    });

    const createdPurchases: Purchase[] = [];
    for (const item of items) {
      const created = await this.checkAndTriggerAutoReorder(item, userId);
      if (created) {
        createdPurchases.push(created);
      }
    }

    return {
      scannedCount: items.length,
      autoOrdersCreated: createdPurchases.length,
      purchases: createdPurchases,
    };
  }
}
