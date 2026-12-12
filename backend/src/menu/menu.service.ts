import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Category } from './entities/category.entity';
import { MenuItem } from './entities/menu-item.entity';
import { MenuItemIngredient } from './entities/menu-item-ingredient.entity';
import {
  CreateCategoryDto,
  CreateMenuItemDto,
  UpdateCategoryDto,
  UpdateMenuItemDto,
} from './dto/menu.dto';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';

@Injectable()
export class MenuService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
    @InjectRepository(MenuItem)
    private readonly menuItemRepo: Repository<MenuItem>,
    @InjectRepository(MenuItemIngredient)
    private readonly ingredientRepo: Repository<MenuItemIngredient>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
  ) {}

  // ---- Categories ----

  async createCategory(dto: CreateCategoryDto): Promise<Category> {
    const existing = await this.categoryRepo.findOne({
      where: { name: dto.name.trim() },
    });
    if (existing) {
      throw new ConflictException(`Category "${dto.name}" already exists`);
    }
    const category = this.categoryRepo.create({
      name: dto.name.trim(),
      description: dto.description?.trim() ?? null,
      isActive: true,
    });
    return this.categoryRepo.save(category);
  }

  findAllCategories(activeOnly = false): Promise<Category[]> {
    return this.categoryRepo.find({
      where: activeOnly ? { isActive: true } : {},
      relations: ['menuItems'],
      order: { name: 'ASC' },
    });
  }

  async findOneCategory(id: number): Promise<Category> {
    const category = await this.categoryRepo.findOne({
      where: { id },
      relations: ['menuItems'],
    });
    if (!category) {
      throw new NotFoundException(`Category #${id} not found`);
    }
    return category;
  }

  async updateCategory(id: number, dto: UpdateCategoryDto): Promise<Category> {
    const category = await this.findOneCategory(id);
    Object.assign(category, dto);
    return this.categoryRepo.save(category);
  }

  async removeCategory(id: number) {
    const category = await this.findOneCategory(id);
    const linkedItems = await this.menuItemRepo.count({
      where: { categoryId: id },
    });
    if (linkedItems > 0) {
      throw new BadRequestException(
        `Cannot delete category #${id} because ${linkedItems} menu item(s) still depend on it`,
      );
    }
    await this.categoryRepo.remove(category);
    return { message: `Category #${id} removed successfully` };
  }

  // ---- Menu Items ----

  async createMenuItem(dto: CreateMenuItemDto): Promise<MenuItem> {
    await this.findOneCategory(dto.categoryId);

    const item = this.menuItemRepo.create({
      categoryId: dto.categoryId,
      name: dto.name.trim(),
      description: dto.description?.trim() ?? null,
      price: dto.price,
      imageUrl: dto.imageUrl ?? null,
      isAvailable: dto.isAvailable ?? true,
      isFeatured: dto.isFeatured ?? false,
    });

    const saved = await this.menuItemRepo.save(item);

    if (dto.ingredients && dto.ingredients.length > 0) {
      await this.replaceIngredients(saved.id, dto.ingredients);
    }

    return this.findOneMenuItem(saved.id);
  }

  async findAllMenuItems(filters?: {
    categoryId?: number;
    availableOnly?: boolean;
    search?: string;
  }) {
    const where: any = {};
    if (filters?.categoryId) where.categoryId = filters.categoryId;
    if (filters?.availableOnly) where.isAvailable = true;
    if (filters?.search && filters.search.trim()) {
      where.name = ILike(`%${filters.search.trim()}%`);
    }

    const items = await this.menuItemRepo.find({
      where,
      relations: ['category', 'ingredients', 'ingredients.inventoryItem'],
      order: { isFeatured: 'DESC', name: 'ASC' },
    });

    return items.map((item) => ({
      ...item,
      price: Number(item.price),
    }));
  }

  async findOneMenuItem(id: number): Promise<MenuItem> {
    const item = await this.menuItemRepo.findOne({
      where: { id },
      relations: ['category', 'ingredients', 'ingredients.inventoryItem'],
    });
    if (!item) {
      throw new NotFoundException(`Menu item #${id} not found`);
    }
    return { ...item, price: Number(item.price) };
  }

  async updateMenuItem(id: number, dto: UpdateMenuItemDto): Promise<MenuItem> {
    const item = await this.menuItemRepo.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException(`Menu item #${id} not found`);
    }

    if (dto.categoryId) {
      await this.findOneCategory(dto.categoryId);
      item.categoryId = dto.categoryId;
    }
    if (dto.name !== undefined) item.name = dto.name.trim();
    if (dto.description !== undefined) item.description = dto.description;
    if (dto.price !== undefined) item.price = dto.price;
    if (dto.imageUrl !== undefined) item.imageUrl = dto.imageUrl;
    if (dto.isAvailable !== undefined) item.isAvailable = dto.isAvailable;
    if (dto.isFeatured !== undefined) item.isFeatured = dto.isFeatured;

    await this.menuItemRepo.save(item);

    if (dto.ingredients !== undefined) {
      await this.replaceIngredients(id, dto.ingredients);
    }

    return this.findOneMenuItem(id);
  }

  /**
   * Deactivates the menu item to prevent breaking historical OrderItem records (FR-06).
   */
  async removeMenuItem(id: number) {
    const item = await this.menuItemRepo.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException(`Menu item #${id} not found`);
    }
    item.isAvailable = false;
    await this.menuItemRepo.save(item);
    return {
      message: `Menu item #${id} deactivated (isAvailable=false) to preserve historical order records`,
      item,
    };
  }

  private async replaceIngredients(
    menuItemId: number,
    ingredients: { inventoryItemId: number; quantityRequired: number }[],
  ) {
    for (const ing of ingredients) {
      const exists = await this.inventoryRepo.findOne({
        where: { id: ing.inventoryItemId },
      });
      if (!exists) {
        throw new NotFoundException(
          `Inventory item #${ing.inventoryItemId} not found`,
        );
      }
    }

    await this.ingredientRepo.delete({ menuItemId });
    const rows = ingredients.map((ing) =>
      this.ingredientRepo.create({
        menuItemId,
        inventoryItemId: ing.inventoryItemId,
        quantityRequired: ing.quantityRequired,
      }),
    );
    await this.ingredientRepo.save(rows);
  }
}
