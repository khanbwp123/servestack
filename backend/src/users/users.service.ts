import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from './entities/user.entity';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';
import { UserRole } from '../common/enums';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
  ) {}

  async create(dto: CreateUserDto): Promise<User> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.usersRepo.findOne({ where: { email } });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = this.usersRepo.create({
      name: dto.name.trim(),
      email,
      passwordHash,
      role: dto.role ?? UserRole.STAFF,
      phone: dto.phone ?? null,
      address: dto.address ?? null,
      isActive: true,
    });

    const saved = await this.usersRepo.save(user);
    return this.findOne(saved.id);
  }

  async findAll(role?: UserRole): Promise<User[]> {
    return this.usersRepo.find({
      where: role ? { role } : {},
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: number): Promise<User> {
    const user = await this.usersRepo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User #${id} not found`);
    }
    return user;
  }

  async findByEmailWithPassword(email: string): Promise<User | null> {
    return this.usersRepo
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('LOWER(user.email) = LOWER(:email)', { email: email.trim() })
      .getOne();
  }

  async update(id: number, dto: UpdateUserDto): Promise<User> {
    const user = await this.findOne(id);

    if (dto.email && dto.email.trim().toLowerCase() !== user.email) {
      const duplicate = await this.usersRepo.findOne({
        where: { email: dto.email.trim().toLowerCase() },
      });
      if (duplicate) {
        throw new ConflictException('Email is already in use');
      }
      user.email = dto.email.trim().toLowerCase();
    }

    if (dto.name !== undefined) user.name = dto.name.trim();
    if (dto.role !== undefined) user.role = dto.role;
    if (dto.phone !== undefined) user.phone = dto.phone;
    if (dto.address !== undefined) user.address = dto.address;
    if (dto.isActive !== undefined) user.isActive = dto.isActive;
    if (dto.password) {
      user.passwordHash = await bcrypt.hash(dto.password, 10);
    }

    await this.usersRepo.save(user);
    return this.findOne(id);
  }

  /**
   * Deactivates the user rather than physically deleting to preserve historical
   * order, purchase, and expense audit trails (Deliverable 2 Section 5.2).
   */
  async remove(id: number): Promise<{ message: string; user: User }> {
    const user = await this.findOne(id);
    user.isActive = false;
    await this.usersRepo.save(user);
    return {
      message: `User #${id} has been deactivated to preserve audit history`,
      user,
    };
  }
}
