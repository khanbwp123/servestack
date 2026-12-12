import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Supplier } from './entities/supplier.entity';
import { CreateSupplierDto, UpdateSupplierDto } from './dto/supplier.dto';

@Injectable()
export class SuppliersService {
  constructor(
    @InjectRepository(Supplier)
    private readonly supplierRepo: Repository<Supplier>,
  ) {}

  create(dto: CreateSupplierDto): Promise<Supplier> {
    const supplier = this.supplierRepo.create({
      name: dto.name.trim(),
      phone: dto.phone.trim(),
      email: dto.email?.trim() ?? null,
      address: dto.address?.trim() ?? null,
      isActive: true,
    });
    return this.supplierRepo.save(supplier);
  }

  findAll(search?: string, activeOnly?: boolean): Promise<Supplier[]> {
    const where: any[] = [];
    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      where.push(
        { name: ILike(q), ...(activeOnly ? { isActive: true } : {}) },
        { phone: ILike(q), ...(activeOnly ? { isActive: true } : {}) },
        { email: ILike(q), ...(activeOnly ? { isActive: true } : {}) },
      );
      return this.supplierRepo.find({ where, order: { name: 'ASC' } });
    }
    return this.supplierRepo.find({
      where: activeOnly ? { isActive: true } : {},
      order: { name: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Supplier> {
    const supplier = await this.supplierRepo.findOne({ where: { id } });
    if (!supplier) {
      throw new NotFoundException(`Supplier #${id} not found`);
    }
    return supplier;
  }

  async update(id: number, dto: UpdateSupplierDto): Promise<Supplier> {
    const supplier = await this.findOne(id);
    Object.assign(supplier, dto);
    return this.supplierRepo.save(supplier);
  }

  async remove(id: number): Promise<{ message: string; supplier: Supplier }> {
    const supplier = await this.findOne(id);
    supplier.isActive = false;
    await this.supplierRepo.save(supplier);
    return {
      message: `Supplier #${id} deactivated to preserve purchase history`,
      supplier,
    };
  }
}
