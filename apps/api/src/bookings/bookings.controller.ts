import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import {
  applyCouponSchema,
  cancelBookingSchema,
  idParamSchema,
  LockSeatsInput,
  lockSeatsSchema,
  UserRole,
  validateTicketSchema,
} from '@lumora/shared';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { BookingsService } from './bookings.service';

@ApiTags('bookings')
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('lock')
  lockSeats(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(lockSeatsSchema)) body: LockSeatsInput,
    @Headers('x-idempotency-key') idempotencyKey?: string,
  ) {
    return this.bookingsService.lockSeatsAndCreateBooking(
      user.id,
      body,
      idempotencyKey,
    );
  }

  @Get('my')
  getMyBookings(@CurrentUser() user: AuthUser) {
    return this.bookingsService.getMyBookings(user.id);
  }

  @Get(':id')
  getById(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bookingsService.getBookingById(id, user.id, user.role);
  }

  @Post(':id/apply-coupon')
  applyCoupon(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(applyCouponSchema)) body: { code: string },
  ) {
    return this.bookingsService.applyCouponToPendingBooking(
      id,
      user.id,
      body.code,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/release')
  releasePending(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bookingsService.releasePendingBooking(id, user.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/cancel')
  cancelBooking(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(cancelBookingSchema)) body: { reason?: string },
  ) {
    return this.bookingsService.cancelBooking(id, user.id, body?.reason);
  }

  @Get(':id/ticket.pdf')
  async downloadTicketPdf(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const { buffer, bookingCode } =
      await this.bookingsService.generateTicketPdf(id, user.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="CineVerse-${bookingCode}.pdf"`,
    );
    res.send(buffer);
  }

  @Roles(UserRole.THEATRE_ADMIN, UserRole.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @Post('scan/validate')
  validateTicket(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(validateTicketSchema))
    body: { bookingCode: string },
  ) {
    return this.bookingsService.validateAndCheckInTicket(
      body.bookingCode,
      user.id,
      user.role,
    );
  }
}
