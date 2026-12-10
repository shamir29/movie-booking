import { forwardRef, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ShowsModule } from '../shows/shows.module';
import { MockPaymentProvider } from './mock-payment.provider';
import { RazorpayPaymentProvider } from './razorpay-payment.provider';
import { PaymentsController } from './payments.controller';
import { PaymentsService, TICKET_QUEUE_NAME } from './payments.service';

@Module({
  imports: [
    forwardRef(() => ShowsModule),
    BullModule.registerQueue({ name: TICKET_QUEUE_NAME }),
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService, MockPaymentProvider, RazorpayPaymentProvider],
  exports: [PaymentsService, MockPaymentProvider, RazorpayPaymentProvider],
})
export class PaymentsModule {}
