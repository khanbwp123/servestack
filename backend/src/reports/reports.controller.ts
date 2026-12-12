import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums';

@ApiTags('Reports & Analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('sales')
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  getSales(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reportsService.getSalesReport(from, to);
  }

  @Get('expenses')
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  getExpenses(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reportsService.getExpensesReport(from, to);
  }

  @Get('summary')
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  getSummary(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reportsService.getDashboardSummary(from, to);
  }

  @Get('analysis')
  @ApiQuery({ name: 'period', enum: ['week', 'month', 'year'], required: false })
  getAnalysis(@Query('period') period?: 'week' | 'month' | 'year') {
    const valid = period === 'month' || period === 'year' ? period : 'week';
    return this.reportsService.getSalesAnalysis(valid);
  }

  @Get('products')
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getProducts(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ) {
    const parsed = limit ? Math.min(50, Math.max(1, parseInt(limit, 10))) : 5;
    return this.reportsService.getProductPerformance(from, to, parsed);
  }
}
