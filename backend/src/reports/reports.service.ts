import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { Order } from '../orders/entities/order.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { Expense } from '../expenses/entities/expense.entity';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';
import { OrderStatus } from '../common/enums';

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(Expense)
    private readonly expenseRepo: Repository<Expense>,
    @InjectRepository(MenuItem)
    private readonly menuItemRepo: Repository<MenuItem>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
  ) {}

  private parseRange(from?: string, to?: string): { start: Date; end: Date } {
    const end = to ? new Date(to) : new Date();
    const start = from
      ? new Date(from)
      : new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new BadRequestException('Invalid date format for "from" or "to"');
    }
    if (start > end) {
      throw new BadRequestException('"from" date must be earlier than "to" date');
    }
    return { start, end };
  }

  /**
   * Date-filtered Sales Summary (FR-12 & Section 5.2).
   * Explicitly excludes CANCELLED and REJECTED orders.
   */
  async getSalesReport(from?: string, to?: string) {
    const { start, end } = this.parseRange(from, to);

    const orders = await this.orderRepo.find({
      where: { createdAt: Between(start, end) },
      order: { createdAt: 'ASC' },
    });

    const validOrders = orders.filter(
      (o) =>
        o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REJECTED,
    );
    const excludedOrdersCount = orders.length - validOrders.length;

    const totalRevenue = validOrders.reduce((s, o) => s + Number(o.total), 0);
    const totalSubtotal = validOrders.reduce((s, o) => s + Number(o.subtotal), 0);
    const totalDiscounts = validOrders.reduce((s, o) => s + Number(o.discount), 0);

    const byPaymentMethod: Record<string, { count: number; total: number }> = {};
    const bySource: Record<string, { count: number; total: number }> = {};

    for (const o of validOrders) {
      byPaymentMethod[o.paymentMethod] = byPaymentMethod[o.paymentMethod] ?? {
        count: 0,
        total: 0,
      };
      byPaymentMethod[o.paymentMethod].count += 1;
      byPaymentMethod[o.paymentMethod].total = Number(
        (byPaymentMethod[o.paymentMethod].total + Number(o.total)).toFixed(2),
      );

      bySource[o.source] = bySource[o.source] ?? { count: 0, total: 0 };
      bySource[o.source].count += 1;
      bySource[o.source].total = Number(
        (bySource[o.source].total + Number(o.total)).toFixed(2),
      );
    }

    return {
      calculationBasis:
        'Excludes CANCELLED and REJECTED orders. Net sales reflect server-calculated order totals after discounts.',
      dateRange: { from: start.toISOString(), to: end.toISOString() },
      totalOrders: validOrders.length,
      excludedOrdersCount,
      totalSubtotal: Number(totalSubtotal.toFixed(2)),
      totalDiscounts: Number(totalDiscounts.toFixed(2)),
      totalSales: Number(totalRevenue.toFixed(2)),
      averageOrderValue:
        validOrders.length > 0
          ? Number((totalRevenue / validOrders.length).toFixed(2))
          : 0,
      byPaymentMethod,
      bySource,
    };
  }

  /**
   * Date-filtered Expense Summary (FR-12). Excludes voided expenses.
   */
  async getExpensesReport(from?: string, to?: string) {
    const { start, end } = this.parseRange(from, to);

    const expenses = await this.expenseRepo.find({
      where: {
        isVoid: false,
        expenseDate: Between(start, end),
      },
      order: { expenseDate: 'DESC' },
    });

    const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
    const byCategory: Record<string, { count: number; total: number }> = {};

    for (const e of expenses) {
      byCategory[e.category] = byCategory[e.category] ?? { count: 0, total: 0 };
      byCategory[e.category].count += 1;
      byCategory[e.category].total = Number(
        (byCategory[e.category].total + Number(e.amount)).toFixed(2),
      );
    }

    return {
      calculationBasis: 'Includes all non-void business expenses within date range.',
      dateRange: { from: start.toISOString(), to: end.toISOString() },
      totalRecords: expenses.length,
      totalExpenses: Number(totalExpenses.toFixed(2)),
      byCategory,
    };
  }

  /**
   * Dashboard Overview: Sales, Expenses, Estimated Net Profit, and Low-Stock Alerts
   */
  async getDashboardSummary(from?: string, to?: string) {
    const sales = await this.getSalesReport(from, to);
    const expenses = await this.getExpensesReport(from, to);
    const inventory = await this.inventoryRepo.find({
      where: { isActive: true },
    });
    const lowStockItems = inventory.filter(
      (i) => Number(i.quantityOnHand) < Number(i.reorderLevel),
    );

    const estimatedNetProfit = Number(
      (sales.totalSales - expenses.totalExpenses).toFixed(2),
    );

    return {
      dateRange: sales.dateRange,
      totalSales: sales.totalSales,
      totalOrders: sales.totalOrders,
      totalExpenses: expenses.totalExpenses,
      estimatedNetProfit,
      lowStockCount: lowStockItems.length,
      lowStockAlerts: lowStockItems.map((i) => ({
        id: i.id,
        name: i.name,
        quantityOnHand: Number(i.quantityOnHand),
        unit: i.unit,
        reorderLevel: Number(i.reorderLevel),
      })),
    };
  }

  /**
   * Admin Sales Analysis by Week / Month / Year + Graph-Ready Series (Instructor Note #5)
   */
  async getSalesAnalysis(period: 'week' | 'month' | 'year' = 'week') {
    const now = new Date();
    let start: Date;
    let bucketKeyFn: (d: Date) => string;
    const orderedLabels: string[] = [];

    if (period === 'week') {
      start = new Date(now);
      start.setDate(now.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      bucketKeyFn = (d) => d.toISOString().slice(0, 10);
      for (let i = 0; i < 7; i++) {
        const dt = new Date(start);
        dt.setDate(start.getDate() + i);
        orderedLabels.push(bucketKeyFn(dt));
      }
    } else if (period === 'month') {
      start = new Date(now);
      start.setDate(now.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      bucketKeyFn = (d) => d.toISOString().slice(0, 10);
      for (let i = 0; i < 30; i++) {
        const dt = new Date(start);
        dt.setDate(start.getDate() + i);
        orderedLabels.push(bucketKeyFn(dt));
      }
    } else {
      // year: last 12 months
      start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
      bucketKeyFn = (d) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      for (let i = 0; i < 12; i++) {
        const dt = new Date(start.getFullYear(), start.getMonth() + i, 1);
        orderedLabels.push(bucketKeyFn(dt));
      }
    }

    const orders = await this.orderRepo.find({
      where: { createdAt: Between(start, now) },
    });
    const expenses = await this.expenseRepo.find({
      where: { isVoid: false, expenseDate: Between(start, now) },
    });

    const buckets = new Map<
      string,
      { sales: number; expenses: number; orders: number }
    >();
    for (const label of orderedLabels) {
      buckets.set(label, { sales: 0, expenses: 0, orders: 0 });
    }

    for (const o of orders) {
      if (
        o.status === OrderStatus.CANCELLED ||
        o.status === OrderStatus.REJECTED
      ) {
        continue;
      }
      const key = bucketKeyFn(new Date(o.createdAt));
      const b = buckets.get(key);
      if (b) {
        b.sales = Number((b.sales + Number(o.total)).toFixed(2));
        b.orders += 1;
      }
    }

    for (const e of expenses) {
      const key = bucketKeyFn(new Date(e.expenseDate));
      const b = buckets.get(key);
      if (b) {
        b.expenses = Number((b.expenses + Number(e.amount)).toFixed(2));
      }
    }

    const series = orderedLabels.map((label) => {
      const b = buckets.get(label)!;
      return {
        label,
        sales: b.sales,
        expenses: b.expenses,
        netProfit: Number((b.sales - b.expenses).toFixed(2)),
        orders: b.orders,
      };
    });

    const totalSales = Number(
      series.reduce((sum, pt) => sum + pt.sales, 0).toFixed(2),
    );
    const totalExpenses = Number(
      series.reduce((sum, pt) => sum + pt.expenses, 0).toFixed(2),
    );

    return {
      period,
      dateRange: { from: start.toISOString(), to: now.toISOString() },
      totals: {
        sales: totalSales,
        expenses: totalExpenses,
        netProfit: Number((totalSales - totalExpenses).toFixed(2)),
        orders: series.reduce((sum, pt) => sum + pt.orders, 0),
      },
      graph: {
        labels: orderedLabels,
        salesSeries: series.map((s) => s.sales),
        expensesSeries: series.map((s) => s.expenses),
        netProfitSeries: series.map((s) => s.netProfit),
        ordersSeries: series.map((s) => s.orders),
      },
      series,
    };
  }

  /**
   * Most-Selling and Worst-Selling Products Report (Instructor Note #5)
   */
  async getProductPerformance(from?: string, to?: string, limit = 5) {
    const { start, end } = this.parseRange(from, to);

    const allItems = await this.menuItemRepo.find({
      relations: ['category'],
    });

    const orderItems = await this.orderItemRepo
      .createQueryBuilder('oi')
      .innerJoin('oi.order', 'o')
      .where('o.createdAt BETWEEN :start AND :end', { start, end })
      .andWhere('o.status NOT IN (:...excluded)', {
        excluded: [OrderStatus.CANCELLED, OrderStatus.REJECTED],
      })
      .select([
        'oi.menuItemId',
        'oi.quantity',
        'oi.lineTotal',
      ])
      .getMany();

    const stats = new Map<number, { unitsSold: number; revenue: number }>();
    for (const item of allItems) {
      stats.set(item.id, { unitsSold: 0, revenue: 0 });
    }

    for (const oi of orderItems) {
      const curr = stats.get(oi.menuItemId) ?? { unitsSold: 0, revenue: 0 };
      curr.unitsSold += oi.quantity;
      curr.revenue = Number((curr.revenue + Number(oi.lineTotal)).toFixed(2));
      stats.set(oi.menuItemId, curr);
    }

    const performance = allItems.map((item) => {
      const s = stats.get(item.id)!;
      return {
        menuItemId: item.id,
        name: item.name,
        category: item.category?.name ?? 'Uncategorized',
        price: Number(item.price),
        isAvailable: item.isAvailable,
        unitsSold: s.unitsSold,
        totalRevenue: s.revenue,
      };
    });

    const mostSelling = [...performance]
      .sort((a, b) => b.unitsSold - a.unitsSold || b.totalRevenue - a.totalRevenue)
      .slice(0, limit);

    const worstSelling = [...performance]
      .sort((a, b) => a.unitsSold - b.unitsSold || a.totalRevenue - b.totalRevenue)
      .slice(0, limit);

    return {
      dateRange: { from: start.toISOString(), to: end.toISOString() },
      totalMenuItemsTracked: performance.length,
      mostSellingProducts: mostSelling,
      worstSellingProducts: worstSelling,
    };
  }
}
