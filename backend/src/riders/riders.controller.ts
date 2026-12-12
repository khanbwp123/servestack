import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RidersService } from './riders.service';
import {
  CreateRiderProfileDto,
  UpdateRiderAvailabilityDto,
  UpdateRiderLocationDto,
} from './dto/rider.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../common/enums';

@ApiTags('Riders')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('riders')
export class RidersController {
  constructor(private readonly ridersService: RidersService) {}

  @Post()
  @Roles(UserRole.ADMIN)
  create(@Body() dto: CreateRiderProfileDto) {
    return this.ridersService.create(dto);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @ApiQuery({ name: 'availableOnly', required: false, type: Boolean })
  findAll(@Query('availableOnly') availableOnly?: string) {
    return this.ridersService.findAll(availableOnly === 'true');
  }

  @Get('me')
  @Roles(UserRole.RIDER)
  myProfile(@CurrentUser() user: AuthUser) {
    return this.ridersService.findByUserId(user.id);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.STAFF, UserRole.RIDER)
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.ridersService.findOne(id);
  }

  @Patch(':id/location')
  @Roles(UserRole.RIDER, UserRole.ADMIN)
  updateLocation(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRiderLocationDto,
  ) {
    return this.ridersService.updateLocation(id, dto);
  }

  @Patch(':id/availability')
  @Roles(UserRole.RIDER, UserRole.ADMIN, UserRole.STAFF)
  setAvailability(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRiderAvailabilityDto,
  ) {
    return this.ridersService.setAvailability(id, dto.isAvailable);
  }
}
