import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { CouponsController } from './coupons.controller';
import { CouponsService } from './coupons.service';

@Module({
  imports: [BookingsModule],
  controllers: [CouponsController],
  providers: [CouponsService],
})
export class CouponsModule {}
