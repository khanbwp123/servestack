import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RiderProfile } from './entities/rider-profile.entity';
import { User } from '../users/entities/user.entity';
import { RidersService } from './riders.service';
import { RidersController } from './riders.controller';

@Module({
  imports: [TypeOrmModule.forFeature([RiderProfile, User])],
  controllers: [RidersController],
  providers: [RidersService],
  exports: [RidersService, TypeOrmModule],
})
export class RidersModule {}
