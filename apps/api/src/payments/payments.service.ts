import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  BookingStatus,
  NotificationType,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { SEAT_LOCK_TTL_SECONDS, SeatSnapshotItem } from '@lumora/shared';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { TicketService } from '../integrations/ticket.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ShowsGateway } from '../shows/shows.gateway';
import { IPaymentProvider } from './payment-provider.interface';
import { MockPaymentProvider } from './mock-payment.provider';
import { RazorpayPaymentProvider } from './razorpay-payment.provider';

export const TICKET_QUEUE_NAME = 'ticket-jobs';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly configService: ConfigService,
    private readonly mockProvider: MockPaymentProvider,
    private readonly razorpayProvider: RazorpayPaymentProvider,
    private readonly ticketService: TicketService,
    private readonly notificationsService: NotificationsService,
    private readonly showsGateway: ShowsGateway,
    @InjectQueue(TICKET_QUEUE_NAME) private readonly ticketQueue: Queue,
  ) {}

  getActiveProvider(): IPaymentProvider {
    const mode =
      this.configService.get<string>('PAYMENT_PROVIDER')?.toLowerCase() ||
      'mock';
    const hasKeys = Boolean(
      this.configService.get<string>('RAZORPAY_KEY_ID') &&
        this.configService.get<string>('RAZORPAY_KEY_SECRET'),
    );
    if (mode === 'razorpay' && hasKeys) {
      return this.razorpayProvider;
    }
    return this.mockProvider;
  }

  private getBookingLockValue(userId: string, lockToken?: string | null): string {
    if (typeof this.redis.buildLockValue === 'function' && lockToken) {
      return this.redis.buildLockValue(userId, lockToken);
    }
    return lockToken ? `${userId}:${lockToken}` : userId;
  }

  private async releaseBookingLocksSafely(
    showId: string,
    seatIds: string[],
    lockValue: string,
  ): Promise<void> {
    if (typeof this.redis.releaseSeatLocks === 'function') {
      await this.redis.releaseSeatLocks(showId, seatIds, lockValue).catch(() => undefined);
      return;
    }
    if (typeof this.redis.forceReleaseSeatLock === 'function') {
      await Promise.all(
        seatIds.map((seatId) =>
          this.redis.forceReleaseSeatLock(showId, seatId).catch(() => undefined),
        ),
      );
    }
  }

  async createOrderForBooking(bookingId: string, userId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { payment: true },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.userId !== userId) {
      throw new ForbiddenException('You do not own this booking');
    }
    if (booking.status !== BookingStatus.PENDING) {
      throw new BadRequestException(
        `Booking is ${booking.status}, cannot create payment order`,
      );
    }
    if (booking.lockExpiresAt && booking.lockExpiresAt < new Date()) {
      throw new BadRequestException('Seat lock expired, please select seats again');
    }

    // Extend Redis lock TTL and DB expiry when a payment order is requested
    const seatIds = booking.seatIds || [];
    if (seatIds.length > 0 && typeof this.redis.extendSeatLocks === 'function') {
      const lockValue = this.getBookingLockValue(userId, booking.lockToken);
      let extended = await this.redis.extendSeatLocks(
        booking.showId,
        seatIds,
        lockValue,
        SEAT_LOCK_TTL_SECONDS,
      );

      let nextLockToken = booking.lockToken;
      if (!extended && typeof this.redis.verifySeatLocks === 'function') {
        const status = await this.redis.verifySeatLocks(
          booking.showId,
          seatIds,
          lockValue,
        );
        if (status === 'TAKEN') {
          throw new ConflictException(
            'Your seat hold expired and one or more seats were taken',
          );
        }
        const alreadyBooked = await this.prisma.bookingSeat.count({
          where: { showId: booking.showId, seatId: { in: seatIds } },
        });
        if (alreadyBooked > 0) {
          throw new ConflictException('One or more selected seats are already booked');
        }
        nextLockToken = randomBytes(16).toString('hex');
        const nextLockValue = this.getBookingLockValue(userId, nextLockToken);
        extended = await this.redis.acquireSeatLocks(
          booking.showId,
          seatIds,
          nextLockValue,
          SEAT_LOCK_TTL_SECONDS,
        );
        if (!extended) {
          throw new ConflictException(
            'Your seat hold expired and seats were taken by another user',
          );
        }
      }

      if (extended) {
        const nextExpiry = new Date(Date.now() + SEAT_LOCK_TTL_SECONDS * 1000);
        await this.prisma.booking.update({
          where: { id: booking.id },
          data: {
            lockExpiresAt: nextExpiry,
            ...(nextLockToken !== booking.lockToken
              ? { lockToken: nextLockToken }
              : {}),
          },
        });
      }
    }

    // Idempotent: return existing CREATED order after refreshing lock TTL
    if (booking.payment && booking.payment.status === PaymentStatus.CREATED) {
      return {
        paymentId: booking.payment.id,
        orderId: booking.payment.providerOrderId,
        amount: booking.payment.amount,
        currency: booking.payment.currency,
        provider: booking.payment.provider,
        razorpayKeyId:
          this.configService.get<string>('RAZORPAY_KEY_ID') || null,
      };
    }

    const provider = this.getActiveProvider();
    const order = await provider.createOrder(
      booking.totalAmount,
      booking.bookingCode,
      { bookingId: booking.id, showId: booking.showId },
    );

    const payment = booking.payment
      ? await this.prisma.payment.update({
          where: { id: booking.payment.id },
          data: {
            provider: order.provider,
            providerOrderId: order.orderId,
            amount: order.amount,
            currency: order.currency,
            status: PaymentStatus.CREATED,
          },
        })
      : await this.prisma.payment.create({
          data: {
            bookingId: booking.id,
            provider: order.provider,
            providerOrderId: order.orderId,
            amount: order.amount,
            currency: order.currency,
            status: PaymentStatus.CREATED,
          },
        });

    return {
      paymentId: payment.id,
      orderId: payment.providerOrderId,
      amount: payment.amount,
      currency: payment.currency,
      provider: payment.provider,
      razorpayKeyId:
        this.configService.get<string>('RAZORPAY_KEY_ID') || null,
    };
  }

  async confirmMockPayment(
    bookingId: string,
    userId: string,
    orderId: string,
    succeed: boolean,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { payment: true },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.userId !== userId) {
      throw new ForbiddenException('Access denied');
    }
    if (!booking.payment || booking.payment.providerOrderId !== orderId) {
      throw new BadRequestException('Payment order mismatch');
    }

    if (!succeed) {
      await this.failPaymentAndRelease(
        booking.id,
        booking.showId,
        booking.seatIds,
        booking.userId,
        booking.lockToken,
      );
      return { status: 'FAILED', bookingId: booking.id };
    }

    const paymentId = `pay_mock_${randomUUID().replace(/-/g, '').slice(0, 14)}`;
    return this.finalizeConfirmedBooking({
      bookingId: booking.id,
      providerOrderId: orderId,
      providerPaymentId: paymentId,
      providerSignature: 'mock_verified_sig',
      webhookEventId: `mock_evt_${orderId}`,
      rawPayload: { mock: true, orderId, paymentId },
      isCapturedPayment: true,
      allowDbFallbackOnCapturedPayment: false,
    });
  }

  async verifyRazorpayPayment(
    userId: string,
    input: {
      bookingId: string;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    },
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: input.bookingId },
      include: { payment: true },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.userId !== userId) {
      throw new ForbiddenException('Access denied');
    }
    if (
      !booking.payment ||
      booking.payment.providerOrderId !== input.razorpayOrderId
    ) {
      throw new BadRequestException('Order ID mismatch');
    }

    const provider = this.getActiveProvider();
    const isValid = provider.verifyPayment(
      input.razorpayOrderId,
      input.razorpayPaymentId,
      input.razorpaySignature,
    );
    if (!isValid) {
      await this.failPaymentAndRelease(
        booking.id,
        booking.showId,
        booking.seatIds,
        booking.userId,
        booking.lockToken,
      );
      throw new BadRequestException('Invalid payment signature');
    }

    return this.finalizeConfirmedBooking({
      bookingId: booking.id,
      providerOrderId: input.razorpayOrderId,
      providerPaymentId: input.razorpayPaymentId,
      providerSignature: input.razorpaySignature,
      rawPayload: input as unknown as Prisma.InputJsonValue,
      isCapturedPayment: true,
      allowDbFallbackOnCapturedPayment: true,
    });
  }

  async handleWebhook(
    rawBody: string,
    signature: string,
    payload: {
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
    eventId?: string,
  ) {
    const provider = this.getActiveProvider();
    if (!provider.verifyWebhookSignature(rawBody, signature)) {
      throw new BadRequestException('Invalid webhook signature');
    }

    const paymentEntity = payload.payload?.payment?.entity;
    const resolvedEventId =
      eventId ||
      (paymentEntity
        ? `${payload.event}:${paymentEntity.id}:${paymentEntity.order_id}`
        : `${payload.event}:${createHash('sha256').update(rawBody).digest('hex').slice(0, 16)}`);

    // Check WebhookEvent table if configured on Prisma client
    if (this.prisma.webhookEvent) {
      const existingWebhook = await this.prisma.webhookEvent.findUnique({
        where: { eventId: resolvedEventId },
      });
      if (existingWebhook) {
        return { received: true, idempotent: true };
      }
    }

    const existingEvent = await this.prisma.payment.findUnique({
      where: { webhookEventId: resolvedEventId },
    });
    if (existingEvent) {
      return { received: true, idempotent: true };
    }

    if (!paymentEntity?.order_id) {
      return { received: true, ignored: true };
    }

    const payment = await this.prisma.payment.findUnique({
      where: { providerOrderId: paymentEntity.order_id },
      include: { booking: true },
    });
    if (!payment) {
      return { received: true, notFound: true };
    }

    // Tolerate out-of-order failed events after booking was already confirmed/captured
    if (
      payload.event === 'payment.failed' &&
      (payment.booking.status === BookingStatus.CONFIRMED ||
        payment.status === PaymentStatus.CAPTURED ||
        payment.status === PaymentStatus.REFUNDED)
    ) {
      if (this.prisma.webhookEvent) {
        await this.prisma.webhookEvent
          .create({
            data: {
              provider: payment.provider,
              eventId: resolvedEventId,
              eventType: payload.event,
              orderId: paymentEntity.order_id,
              paymentId: paymentEntity.id,
              status: 'IGNORED_OUT_OF_ORDER',
              payload: payload as unknown as Prisma.InputJsonValue,
            },
          })
          .catch(() => undefined);
      }
      return { received: true, ignoredOutOfOrder: true };
    }

    if (this.prisma.webhookEvent) {
      try {
        await this.prisma.webhookEvent.create({
          data: {
            provider: payment.provider,
            eventId: resolvedEventId,
            eventType: payload.event,
            orderId: paymentEntity.order_id,
            paymentId: paymentEntity.id,
            status: 'PROCESSED',
            payload: payload as unknown as Prisma.InputJsonValue,
          },
        });
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          return { received: true, idempotent: true };
        }
        throw err;
      }
    }

    if (payload.event === 'payment.captured') {
      await this.finalizeConfirmedBooking({
        bookingId: payment.bookingId,
        providerOrderId: payment.providerOrderId,
        providerPaymentId: paymentEntity.id,
        providerSignature: signature,
        webhookEventId: resolvedEventId,
        rawPayload: payload as unknown as Prisma.InputJsonValue,
        isCapturedPayment: true,
        allowDbFallbackOnCapturedPayment: true,
      });
    } else if (payload.event === 'payment.failed') {
      await this.failPaymentAndRelease(
        payment.bookingId,
        payment.booking.showId,
        payment.booking.seatIds,
        payment.booking.userId,
        payment.booking.lockToken,
      );
    }

    return { received: true };
  }

  async finalizeConfirmedBooking(params: {
    bookingId: string;
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
    webhookEventId?: string;
    rawPayload?: Prisma.InputJsonValue;
    isCapturedPayment?: boolean;
    allowDbFallbackOnCapturedPayment?: boolean;
  }) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: params.bookingId },
      include: {
        payment: true,
        user: true,
        show: {
          include: {
            movie: true,
            screen: { include: { theatre: true } },
          },
        },
      },
    });
    if (!booking) throw new NotFoundException('Booking not found');

    if (booking.status === BookingStatus.CONFIRMED) {
      return booking;
    }
    if (booking.status === BookingStatus.CANCELLED) {
      await this.autoRefundCapturedPayment(
        booking,
        params.providerPaymentId,
        params.webhookEventId,
        params.rawPayload,
        'Auto-refunded: payment arrived after booking cancellation',
      );
      throw new ConflictException(
        'Booking was already cancelled; any captured payment has been automatically refunded.',
      );
    }

    const expectedLockValue = this.getBookingLockValue(
      booking.userId,
      booking.lockToken,
    );
    let activeLockValue = expectedLockValue;
    let reacquiredLockValue: string | null = null;

    if (typeof this.redis.verifySeatLocks === 'function') {
      let lockStatus: 'VALID' | 'EXPIRED' | 'TAKEN' = 'VALID';
      try {
        lockStatus = await this.redis.verifySeatLocks(
          booking.showId,
          booking.seatIds,
          expectedLockValue,
        );
      } catch (err) {
        if (
          err instanceof ServiceUnavailableException &&
          params.allowDbFallbackOnCapturedPayment
        ) {
          this.logger.warn(
            `Redis unavailable during captured-payment confirm for ${booking.id}; relying on DB constraint guard`,
          );
          lockStatus = 'VALID';
        } else {
          throw err;
        }
      }

      if (lockStatus === 'TAKEN') {
        await this.autoRefundCapturedPayment(
          booking,
          params.providerPaymentId,
          params.webhookEventId,
          params.rawPayload,
          'Auto-refunded: seat lock expired and seats were held by another guest',
        );
        throw new ConflictException(
          'Your seat hold expired and selected seats were taken by another guest. Payment has been automatically refunded.',
        );
      }

      if (lockStatus === 'EXPIRED') {
        // Attempt atomic re-acquisition if seats are still free in DB and Redis
        const existingBooked = await this.prisma.bookingSeat.count({
          where: { showId: booking.showId, seatId: { in: booking.seatIds } },
        });
        if (existingBooked > 0) {
          await this.autoRefundCapturedPayment(
            booking,
            params.providerPaymentId,
            params.webhookEventId,
            params.rawPayload,
            'Auto-refunded: seat lock expired and seats were already booked',
          );
          throw new ConflictException(
            'Your seat hold expired and selected seats were booked by another guest. Payment has been automatically refunded.',
          );
        }

        const freshToken = randomBytes(16).toString('hex');
        const freshValue = this.getBookingLockValue(booking.userId, freshToken);
        const reacquired = await this.redis.acquireSeatLocks(
          booking.showId,
          booking.seatIds,
          freshValue,
          SEAT_LOCK_TTL_SECONDS,
        );
        if (!reacquired) {
          await this.autoRefundCapturedPayment(
            booking,
            params.providerPaymentId,
            params.webhookEventId,
            params.rawPayload,
            'Auto-refunded: seat lock expired and could not be re-acquired',
          );
          throw new ConflictException(
            'Your seat hold expired and selected seats are no longer available. Payment has been automatically refunded.',
          );
        }
        activeLockValue = freshValue;
        reacquiredLockValue = freshValue;
      }
    }

    const seatSnapshot = booking.seatSnapshot as unknown as SeatSnapshotItem[];
    const qrContent = await this.ticketService.generateQrPayload(
      booking.bookingCode,
      booking.showId,
    );

    const allowedStatuses =
      params.isCapturedPayment || reacquiredLockValue
        ? [BookingStatus.PENDING, BookingStatus.EXPIRED]
        : [BookingStatus.PENDING];

    let confirmedBooking;
    try {
      confirmedBooking = await this.prisma.$transaction(async (tx) => {
        const claim = await tx.booking.updateMany({
          where: { id: booking.id, status: { in: allowedStatuses } },
          data: {
            status: BookingStatus.CONFIRMED,
            confirmedAt: new Date(),
            qrCodeData: qrContent,
          },
        });

        if (claim.count === 0) {
          const current = await tx.booking.findUnique({
            where: { id: booking.id },
          });
          if (current?.status === BookingStatus.CONFIRMED) {
            return current;
          }
          throw new ConflictException('Booking is no longer pending');
        }

        await tx.bookingSeat.createMany({
          data: seatSnapshot.map((s) => ({
            bookingId: booking.id,
            showId: booking.showId,
            seatId: s.seatId,
            price: s.price,
          })),
        });

        await tx.payment.update({
          where: { bookingId: booking.id },
          data: {
            status: PaymentStatus.CAPTURED,
            providerPaymentId: params.providerPaymentId,
            providerSignature: params.providerSignature,
            webhookEventId: params.webhookEventId,
            rawPayload: params.rawPayload,
          },
        });

        if (booking.couponId && tx.coupon) {
          const coupon = await tx.coupon.findUnique({
            where: { id: booking.couponId },
          });
          if (coupon) {
            const couponClaim = await tx.coupon.updateMany({
              where: {
                id: coupon.id,
                ...(coupon.usageLimit != null
                  ? { usedCount: { lt: coupon.usageLimit } }
                  : {}),
              },
              data: { usedCount: { increment: 1 } },
            });
            if (couponClaim.count === 0) {
              throw new ConflictException('Coupon usage limit reached');
            }
          }
        }

        return tx.booking.findUnique({ where: { id: booking.id } });
      });
    } catch (err) {
      if (reacquiredLockValue) {
        await this.releaseBookingLocksSafely(
          booking.showId,
          booking.seatIds,
          reacquiredLockValue,
        );
      }
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        await this.autoRefundCapturedPayment(
          booking,
          params.providerPaymentId,
          params.webhookEventId,
          params.rawPayload,
          'Auto-refunded: unique seat booking conflict',
        );
        throw new ConflictException(
          'One or more selected seats were already booked. Any captured payment has been automatically refunded.',
        );
      }
      throw err;
    }

    // Release our lock token (seats are permanently stored in BookingSeat)
    await this.releaseBookingLocksSafely(
      booking.showId,
      booking.seatIds,
      activeLockValue,
    );

    // Emit live WebSocket update to room show:{showId}
    this.showsGateway.emitSeatsUpdated(booking.showId, {
      showId: booking.showId,
      seatIds: booking.seatIds,
      status: 'BOOKED',
    });

    await this.notificationsService.create(
      booking.userId,
      'Booking Confirmed!',
      `Your tickets for ${booking.show.movie.title} (${booking.bookingCode}) are confirmed.`,
      NotificationType.BOOKING,
      { bookingId: booking.id, bookingCode: booking.bookingCode },
    );

    // Enqueue email + PDF e-ticket job
    await this.ticketQueue
      .add('send-ticket-email', { bookingId: booking.id })
      .catch((err) =>
        this.logger.warn(`Failed to enqueue ticket email: ${err.message}`),
      );

    return confirmedBooking;
  }

  private async autoRefundCapturedPayment(
    booking: {
      id: string;
      userId: string;
      bookingCode: string;
      totalAmount: number;
      show: { movie: { title: string } };
      payment: { id: string; status: PaymentStatus; providerPaymentId: string | null } | null;
    },
    providerPaymentId: string,
    webhookEventId: string | undefined,
    rawPayload: Prisma.InputJsonValue | undefined,
    reason: string,
  ): Promise<void> {
    if (!booking.payment) return;
    if (booking.payment.status === PaymentStatus.REFUNDED) return;

    const refundTargetPaymentId =
      booking.payment.providerPaymentId || providerPaymentId;

    try {
      if (refundTargetPaymentId && booking.totalAmount > 0) {
        const provider = this.getActiveProvider();
        await provider.refundPayment(refundTargetPaymentId, booking.totalAmount);
      }
      await this.prisma.$transaction([
        this.prisma.payment.update({
          where: { id: booking.payment.id },
          data: {
            status: PaymentStatus.REFUNDED,
            providerPaymentId: refundTargetPaymentId,
            refundedAt: new Date(),
            ...(webhookEventId ? { webhookEventId } : {}),
            ...(rawPayload ? { rawPayload } : {}),
          },
        }),
        this.prisma.booking.updateMany({
          where: {
            id: booking.id,
            status: { in: [BookingStatus.PENDING, BookingStatus.EXPIRED] },
          },
          data: {
            status: BookingStatus.CANCELLED,
            cancelledAt: new Date(),
            cancellationReason: reason,
            refundAmount: booking.totalAmount,
          },
        }),
      ]);

      await this.notificationsService.create(
        booking.userId,
        'Automatic Refund Issued',
        `Your hold for ${booking.show.movie.title} (${booking.bookingCode}) expired before confirmation and seats were taken. A full refund of ₹${Math.round(booking.totalAmount / 100)} has been issued.`,
        NotificationType.REFUND,
        { bookingId: booking.id, refundAmount: booking.totalAmount },
      );
    } catch (err) {
      this.logger.error(
        `Auto-refund failed for booking ${booking.id}: ${(err as Error).message}`,
      );
    }
  }

  async reconcileCapturedPayments(): Promise<number> {
    const stuckPayments = await this.prisma.payment.findMany({
      where: {
        status: PaymentStatus.CAPTURED,
        booking: {
          status: { in: [BookingStatus.PENDING, BookingStatus.EXPIRED] },
        },
      },
      include: { booking: true },
      take: 50,
    });

    let fixed = 0;
    for (const payment of stuckPayments) {
      try {
        await this.finalizeConfirmedBooking({
          bookingId: payment.bookingId,
          providerOrderId: payment.providerOrderId,
          providerPaymentId: payment.providerPaymentId || `recon_${payment.id}`,
          providerSignature: payment.providerSignature || 'reconciled',
          isCapturedPayment: true,
          allowDbFallbackOnCapturedPayment: true,
        });
        fixed += 1;
      } catch (err) {
        this.logger.warn(
          `Reconciled captured payment ${payment.id} with conflict/refund: ${(err as Error).message}`,
        );
        fixed += 1;
      }
    }
    return fixed;
  }

  private async failPaymentAndRelease(
    bookingId: string,
    showId: string,
    seatIds: string[],
    userId: string,
    lockToken?: string | null,
  ) {
    await this.prisma.$transaction([
      this.prisma.payment.updateMany({
        where: { bookingId, status: PaymentStatus.CREATED },
        data: { status: PaymentStatus.FAILED },
      }),
      this.prisma.booking.updateMany({
        where: { id: bookingId, status: BookingStatus.PENDING },
        data: { status: BookingStatus.EXPIRED },
      }),
    ]);

    const lockValue = this.getBookingLockValue(userId, lockToken);
    await this.releaseBookingLocksSafely(showId, seatIds, lockValue);

    this.showsGateway.emitSeatsUpdated(showId, {
      showId,
      seatIds,
      status: 'AVAILABLE',
    });
  }
}