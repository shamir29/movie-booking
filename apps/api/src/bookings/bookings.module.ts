import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PaymentsModule } from '../payments/payments.module';
import { TICKET_QUEUE_NAME } from '../payments/payments.service';
import { ShowsModule } from '../shows/shows.module';
import { BookingsController } from './bookings.controller';
import {
  BookingExpiryProcessor,
  TicketEmailProcessor,
} from './bookings.processor';
import { BOOKING_EXPIRY_QUEUE, BookingsService } from './bookings.service';

@Module({
  imports: [
    ShowsModule,
    PaymentsModule,
    BullModule.registerQueue(
      { name: BOOKING_EXPIRY_QUEUE },
      { name: TICKET_QUEUE_NAME },
    ),
  ],
  controllers: [BookingsController],
  providers: [BookingsService, BookingExpiryProcessor, TicketEmailProcessor],
  exports: [BookingsService],
})
export class BookingsModule {}
