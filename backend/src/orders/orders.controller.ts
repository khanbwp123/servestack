import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import {
  AssignRiderDto,
  CreateOrderDto,
  RejectOrderDto,
  UpdateDeliveryStatusDto,
  UpdateOrderDto,
  UpdateOrderStatusDto,
  WhatsappHandoffDto,
} from './dto/order.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { OrderSource, OrderStatus, UserRole } from '../common/enums';

@ApiTags('Orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @UseGuards(OptionalJwtAuthGuard)
  create(@Body() dto: CreateOrderDto, @CurrentUser() user?: AuthUser) {
    return this.ordersService.create(dto, user);
  }

  @Post('whatsapp-handoff')
  whatsappHandoff(@Body() dto: WhatsappHandoffDto) {
    return this.ordersService.buildWhatsappHandoff(dto);
  }

  @Get()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @ApiQuery({ name: 'status', enum: OrderStatus, required: false })
  @ApiQuery({ name: 'source', enum: OrderSource, required: false })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  findAll(
    @Query('status') status?: OrderStatus,
    @Query('source') source?: OrderSource,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.ordersService.findAll({ status, source, from, to });
  }

  @Get('my-orders')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  myOrders(@CurrentUser() user: AuthUser) {
    return this.ordersService.findAll({ customerId: user.id });
  }

  @Get('rider-deliveries')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.RIDER)
  riderDeliveries(@CurrentUser() user: AuthUser) {
    return this.ordersService.getRiderDeliveries(user.id);
  }

  @Get(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.ordersService.findOne(id);
  }

  @Get(':id/tracking')
  getTracking(@Param('id', ParseIntPipe) id: number) {
    return this.ordersService.getOrderTracking(id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateOrderDto) {
    return this.ordersService.update(id, dto);
  }

  @Patch(':id/status')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(id, dto.status, dto.reason);
  }

  @Patch(':id/accept')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  accept(@Param('id', ParseIntPipe) id: number) {
    return this.ordersService.acceptOrder(id);
  }

  @Patch(':id/reject')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  reject(@Param('id', ParseIntPipe) id: number, @Body() dto: RejectOrderDto) {
    return this.ordersService.rejectOrder(id, dto.reason);
  }

  @Patch(':id/assign-rider')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  assignRider(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignRiderDto,
  ) {
    return this.ordersService.assignRider(id, dto.riderId);
  }

  @Patch(':id/delivery-status')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.RIDER, UserRole.ADMIN, UserRole.STAFF)
  updateDeliveryStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDeliveryStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.updateDeliveryStatus(id, dto.deliveryStatus, user);
  }

  @Post(':id/reorder')
  @UseGuards(OptionalJwtAuthGuard)
  reorder(@Param('id', ParseIntPipe) id: number, @CurrentUser() user?: AuthUser) {
    return this.ordersService.reorder(id, user);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.ordersService.remove(id);
  }
}
