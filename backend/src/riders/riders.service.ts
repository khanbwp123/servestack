import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RiderProfile } from './entities/rider-profile.entity';
import { User } from '../users/entities/user.entity';
import {
  CreateRiderProfileDto,
  UpdateRiderLocationDto,
} from './dto/rider.dto';
import { UserRole } from '../common/enums';

@Injectable()
export class RidersService {
  constructor(
    @InjectRepository(RiderProfile)
    private readonly riderRepo: Repository<RiderProfile>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async create(dto: CreateRiderProfileDto): Promise<RiderProfile> {
    const user = await this.userRepo.findOne({ where: { id: dto.userId } });
    if (!user) {
      throw new NotFoundException(`User #${dto.userId} not found`);
    }
    if (user.role !== UserRole.RIDER) {
      throw new BadRequestException(
        `User #${dto.userId} must have role RIDER to create a rider profile`,
      );
    }
    const existing = await this.riderRepo.findOne({
      where: { userId: dto.userId },
    });
    if (existing) {
      throw new ConflictException(`Rider profile already exists for user #${dto.userId}`);
    }

    const rider = this.riderRepo.create({
      userId: dto.userId,
      vehicleType: dto.vehicleType ?? 'Motorcycle',
      vehicleNumber: dto.vehicleNumber ?? null,
      isAvailable: true,
    });
    return this.riderRepo.save(rider);
  }

  findAll(availableOnly = false): Promise<RiderProfile[]> {
    return this.riderRepo.find({
      where: availableOnly ? { isAvailable: true } : {},
      relations: ['user'],
      order: { id: 'ASC' },
    });
  }

  async findOne(id: number): Promise<RiderProfile> {
    const rider = await this.riderRepo.findOne({
      where: { id },
      relations: ['user'],
    });
    if (!rider) {
      throw new NotFoundException(`Rider #${id} not found`);
    }
    return rider;
  }

  async findByUserId(userId: number): Promise<RiderProfile> {
    const rider = await this.riderRepo.findOne({
      where: { userId },
      relations: ['user'],
    });
    if (!rider) {
      throw new NotFoundException(`Rider profile not found for user #${userId}`);
    }
    return rider;
  }

  async updateLocation(
    id: number,
    dto: UpdateRiderLocationDto,
  ): Promise<RiderProfile> {
    const rider = await this.findOne(id);
    rider.currentLat = dto.lat;
    rider.currentLng = dto.lng;
    if (dto.isAvailable !== undefined) {
      rider.isAvailable = dto.isAvailable;
    }
    return this.riderRepo.save(rider);
  }

  async setAvailability(id: number, isAvailable: boolean): Promise<RiderProfile> {
    const rider = await this.findOne(id);
    rider.isAvailable = isAvailable;
    return this.riderRepo.save(rider);
  }
}
