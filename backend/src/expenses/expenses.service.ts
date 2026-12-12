import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { Expense } from './entities/expense.entity';
import { CreateExpenseDto, UpdateExpenseDto } from './dto/expense.dto';

@Injectable()
export class ExpensesService {
  constructor(
    @InjectRepository(Expense)
    private readonly expenseRepo: Repository<Expense>,
  ) {}

  create(dto: CreateExpenseDto, userId: number): Promise<Expense> {
    const expense = this.expenseRepo.create({
      createdById: userId,
      category: dto.category.trim(),
      amount: dto.amount,
      description: dto.description.trim(),
      expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : new Date(),
      isVoid: false,
    });
    return this.expenseRepo.save(expense);
  }

  async findAll(filters?: { from?: string; to?: string; category?: string }) {
    const where: any = { isVoid: false };
    if (filters?.category) where.category = filters.category;
    if (filters?.from && filters?.to) {
      where.expenseDate = Between(new Date(filters.from), new Date(filters.to));
    }

    const expenses = await this.expenseRepo.find({
      where,
      relations: ['createdBy'],
      order: { expenseDate: 'DESC' },
    });

    return expenses.map((e) => ({ ...e, amount: Number(e.amount) }));
  }

  async findOne(id: number): Promise<Expense> {
    const expense = await this.expenseRepo.findOne({
      where: { id },
      relations: ['createdBy'],
    });
    if (!expense) {
      throw new NotFoundException(`Expense #${id} not found`);
    }
    return expense;
  }

  async update(id: number, dto: UpdateExpenseDto): Promise<Expense> {
    const expense = await this.findOne(id);
    Object.assign(expense, {
      ...dto,
      expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : expense.expenseDate,
    });
    return this.expenseRepo.save(expense);
  }

  /**
   * Marks financial expense record void instead of physically deleting (Section 5.2).
   */
  async remove(id: number) {
    const expense = await this.findOne(id);
    expense.isVoid = true;
    await this.expenseRepo.save(expense);
    return {
      message: `Expense #${id} marked void to preserve financial audit history`,
      expense,
    };
  }
}
