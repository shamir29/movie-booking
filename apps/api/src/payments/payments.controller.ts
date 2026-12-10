import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  confirmMockPaymentSchema,
  createPaymentOrderSchema,
  verifyRazorpayPaymentSchema,
} from '@lumora/shared';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('create-order')
  createOrder(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createPaymentOrderSchema))
    body: { bookingId: string },
  ) {
    return this.paymentsService.createOrderForBooking(body.bookingId, user.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('mock/confirm')
  confirmMock(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(confirmMockPaymentSchema))
    body: { bookingId: string; orderId: string; succeed: boolean },
  ) {
    return this.paymentsService.confirmMockPayment(
      body.bookingId,
      user.id,
      body.orderId,
      body.succeed,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('verify')
  verifyRazorpay(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(verifyRazorpayPaymentSchema))
    body: {
      bookingId: string;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    },
  ) {
    return this.paymentsService.verifyRazorpayPayment(user.id, body);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('webhook')
  webhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-razorpay-signature') signature = '',
    @Headers('x-razorpay-event-id') eventId: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    if (!req.rawBody) {
      throw new BadRequestException('Missing raw webhook body');
    }
    const rawBody = req.rawBody.toString('utf8');
    return this.paymentsService.handleWebhook(
      rawBody,
      signature,
      body as {
        event: string;
        payload?: {
          payment?: {
            entity?: {
              id: string;
              order_id: string;
              amount: number;
              status: string;
            };
          };
        };
      },
      eventId,
    );
  }
}
