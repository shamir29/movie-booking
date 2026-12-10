import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  BookingStatus,
  CouponDiscountType,
  NotificationType,
  PaymentStatus,
  SeatCategory,
  UserRole,
} from '@prisma/client';
import {
  calculateConvenienceFee,
  CANCELLATION_CUTOFF_HOURS,
  getShowSeatPrice,
  LockSeatsInput,
  SEAT_LOCK_TTL_SECONDS,
  SeatCategory as SharedSeatCategory,
  SeatSnapshotItem,
} from '@lumora/shared';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { TicketService } from '../integrations/ticket.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ShowsGateway } from '../shows/shows.gateway';
import { PaymentsService } from '../payments/payments.service';

export const BOOKING_EXPIRY_QUEUE = 'booking-expiry';

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly ticketService: TicketService,
    private readonly notificationsService: NotificationsService,
    private readonly showsGateway: ShowsGateway,
    private readonly paymentsService: PaymentsService,
    @InjectQueue(BOOKING_EXPIRY_QUEUE) private readonly expiryQueue: Queue,
  ) {}

  private generateBookingCode(): string {
    return `LUM-${randomBytes(3).toString('hex').toUpperCase()}`;
  }

  async lockSeatsAndCreateBooking(
    userId: string,
    input: LockSeatsInput,
    idempotencyKey?: string,
  ) {
    if (idempotencyKey) {
      const existing = await this.prisma.booking.findUnique({
        where: { idempotencyKey },
        include: {
          show: {
            include: {
              movie: true,
              screen: { include: { theatre: true } },
            },
          },
          coupon: true,
        },
      });
      if (existing) {
        if (existing.userId !== userId) {
          throw new ForbiddenException('Idempotency key belongs to another user');
        }
        return existing;
      }
    }

    const uniqueSeatIds = Array.from(new Set(input.seatIds));
    const show = await this.prisma.show.findUnique({
      where: { id: input.showId },
      include: {
        movie: true,
        screen: {
          include: {
            theatre: true,
            seats: { where: { id: { in: uniqueSeatIds }, isActive: true } },
          },
        },
        bookingSeats: {
          where: { seatId: { in: uniqueSeatIds } },
        },
      },
    });

    if (!show || !show.isActive) {
      throw new NotFoundException('Show not found or inactive');
    }
    if (!show.screen.theatre.isApproved || !show.screen.theatre.isActive) {
      throw new BadRequestException('Theatre is not currently active for bookings');
    }
    if (show.startTime <= new Date()) {
      throw new BadRequestException('Cannot book seats for a show that has already started');
    }
    if (show.screen.seats.length !== uniqueSeatIds.length) {
      throw new BadRequestException('One or more selected seats are invalid');
    }
    if (show.bookingSeats.length > 0) {
      throw new ConflictException('One or more selected seats are already booked');
    }

    // Fail closed if Redis is offline BEFORE touching pending state
    const lockToken = randomBytes(16).toString('hex');
    const lockValue = this.redis.buildLockValue(userId, lockToken);

    // Expire any previous PENDING booking by the same user for this show and release its exact lock token
    const priorPending = await this.prisma.booking.findMany({
      where: { userId, showId: show.id, status: BookingStatus.PENDING },
    });
    if (priorPending.length > 0) {
      await Promise.all(
        priorPending.map((oldBooking) => {
          const oldLockValue = oldBooking.lockToken
            ? this.redis.buildLockValue(userId, oldBooking.lockToken)
            : userId;
          return this.redis.releaseSeatLocks(
            show.id,
            oldBooking.seatIds,
            oldLockValue,
          );
        }),
      );
      await this.prisma.booking.updateMany({
        where: { userId, showId: show.id, status: BookingStatus.PENDING },
        data: { status: BookingStatus.EXPIRED },
      });
      const oldSeatIds = priorPending
        .flatMap((b) => b.seatIds)
        .filter((id) => !uniqueSeatIds.includes(id));
      if (oldSeatIds.length > 0) {
        this.showsGateway.emitSeatsUpdated(show.id, {
          showId: show.id,
          seatIds: oldSeatIds,
          status: 'AVAILABLE',
        });
      }
    }

    // All-or-nothing atomic multi-seat lock acquisition via Redis Lua
    const acquired = await this.redis.acquireSeatLocks(
      show.id,
      uniqueSeatIds,
      lockValue,
      SEAT_LOCK_TTL_SECONDS,
    );
    if (!acquired) {
      throw new ConflictException(
        'One or more selected seats are currently locked by another user',
      );
    }

    let booking;
    try {
      // Build seat snapshot & calculate pricing
      const seatSnapshot: SeatSnapshotItem[] = show.screen.seats.map((seat) => {
        const category = seat.category as unknown as SharedSeatCategory;
        const price = getShowSeatPrice(category, {
          priceRegular: show.priceRegular,
          pricePremium: show.pricePremium,
          priceRecliner: show.priceRecliner,
        });
        return {
          seatId: seat.id,
          label: seat.label,
          row: seat.row,
          number: seat.number,
          category,
          price,
        };
      });

      const subtotalAmount = seatSnapshot.reduce((sum, s) => sum + s.price, 0);
      const convenienceFee = calculateConvenienceFee(subtotalAmount);

      let discountAmount = 0;
      let couponId: string | null = null;
      if (input.couponCode) {
        const coupon = await this.validateCoupon(input.couponCode, subtotalAmount);
        discountAmount = coupon.discountAmount;
        couponId = coupon.couponId;
      }

      const totalAmount = Math.max(
        0,
        subtotalAmount + convenienceFee - discountAmount,
      );
      const lockExpiresAt = new Date(Date.now() + SEAT_LOCK_TTL_SECONDS * 1000);

      booking = await this.prisma.booking.create({
        data: {
          bookingCode: this.generateBookingCode(),
          userId,
          showId: show.id,
          status: BookingStatus.PENDING,
          seatIds: uniqueSeatIds,
          seatSnapshot: seatSnapshot as unknown as object[],
          subtotalAmount,
          convenienceFee,
          discountAmount,
          totalAmount,
          couponId,
          idempotencyKey: idempotencyKey || null,
          lockToken,
          lockExpiresAt,
        },
        include: {
          show: {
            include: {
              movie: true,
              screen: { include: { theatre: true } },
            },
          },
          coupon: true,
        },
      });
    } catch (err) {
      await this.redis
        .releaseSeatLocks(show.id, uniqueSeatIds, lockValue)
        .catch(() => undefined);
      throw err;
    }

    // Notify room show:{showId}
    this.showsGateway.emitSeatsUpdated(show.id, {
      showId: show.id,
      seatIds: uniqueSeatIds,
      status: 'LOCKED',
      lockedByUserId: userId,
    });

    // Schedule BullMQ stale booking expiry job
    await this.expiryQueue
      .add(
        'expire-booking',
        { bookingId: booking.id },
        { delay: SEAT_LOCK_TTL_SECONDS * 1000 + 2000, removeOnComplete: true },
      )
      .catch((err) =>
        this.logger.warn(`Failed to enqueue expiry job: ${err.message}`),
      );

    return booking;
  }

  async validateCoupon(code: string, subtotalAmount: number) {
    const coupon = await this.prisma.coupon.findUnique({
      where: { code: code.trim().toUpperCase() },
    });
    const now = new Date();
    if (
      !coupon ||
      !coupon.isActive ||
      coupon.validFrom > now ||
      coupon.validUntil < now
    ) {
      throw new BadRequestException('Invalid or expired coupon code');
    }
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestException('Coupon usage limit reached');
    }
    if (subtotalAmount < coupon.minOrderAmount) {
      throw new BadRequestException(
        `Minimum order amount for this coupon is ₹${Math.round(coupon.minOrderAmount / 100)}`,
      );
    }

    let discountAmount = 0;
    if (coupon.discountType === CouponDiscountType.PERCENTAGE) {
      discountAmount = Math.round((subtotalAmount * coupon.discountValue) / 100);
      if (coupon.maxDiscount && discountAmount > coupon.maxDiscount) {
        discountAmount = coupon.maxDiscount;
      }
    } else {
      discountAmount = Math.min(coupon.discountValue, subtotalAmount);
    }

    return {
      couponId: coupon.id,
      code: coupon.code,
      description: coupon.description,
      discountAmount,
    };
  }

  async applyCouponToPendingBooking(
    bookingId: string,
    userId: string,
    code: string,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.userId !== userId) throw new ForbiddenException('Access denied');
    if (booking.status !== BookingStatus.PENDING) {
      throw new BadRequestException('Can only apply coupons to pending bookings');
    }

    const coupon = await this.validateCoupon(code, booking.subtotalAmount);
    const totalAmount = Math.max(
      0,
      booking.subtotalAmount + booking.convenienceFee - coupon.discountAmount,
    );

    return this.prisma.booking.update({
      where: { id: booking.id },
      data: {
        couponId: coupon.couponId,
        discountAmount: coupon.discountAmount,
        totalAmount,
      },
      include: {
        show: {
          include: {
            movie: true,
            screen: { include: { theatre: true } },
          },
        },
        coupon: true,
      },
    });
  }

  async releasePendingBooking(bookingId: string, userId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.userId !== userId) throw new ForbiddenException('Access denied');
    if (booking.status !== BookingStatus.PENDING) {
      return booking;
    }

    const updated = await this.prisma.booking.update({
      where: { id: booking.id },
      data: { status: BookingStatus.EXPIRED },
    });

    const lockValue = booking.lockToken
      ? this.redis.buildLockValue(userId, booking.lockToken)
      : userId;
    await this.redis
      .releaseSeatLocks(booking.showId, booking.seatIds, lockValue)
      .catch(() => undefined);

    this.showsGateway.emitSeatsUpdated(booking.showId, {
      showId: booking.showId,
      seatIds: booking.seatIds,
      status: 'AVAILABLE',
    });

    return updated;
  }

  async expireStaleBooking(bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });
    if (!booking || booking.status !== BookingStatus.PENDING) {
      return;
    }
    if (booking.lockExpiresAt && booking.lockExpiresAt > new Date()) {
      return;
    }

    const updated = await this.prisma.booking.updateMany({
      where: {
        id: booking.id,
        status: BookingStatus.PENDING,
        OR: [{ lockExpiresAt: null }, { lockExpiresAt: { lte: new Date() } }],
      },
      data: { status: BookingStatus.EXPIRED },
    });
    if (updated.count === 0) return;

    const lockValue = booking.lockToken
      ? this.redis.buildLockValue(booking.userId, booking.lockToken)
      : booking.userId;

    await this.redis
      .releaseSeatLocks(booking.showId, booking.seatIds, lockValue)
      .catch(() => undefined);

    // Emit AVAILABLE only for seats not held by a newer active PENDING booking
    const activeNewer = await this.prisma.booking.findFirst({
      where: {
        userId: booking.userId,
        showId: booking.showId,
        status: BookingStatus.PENDING,
        lockExpiresAt: { gt: new Date() },
      },
    });
    const activeSeatSet = new Set(activeNewer?.seatIds || []);
    const seatsToEmit = booking.seatIds.filter((id) => !activeSeatSet.has(id));

    if (seatsToEmit.length > 0) {
      this.showsGateway.emitSeatsUpdated(booking.showId, {
        showId: booking.showId,
        seatIds: seatsToEmit,
        status: 'AVAILABLE',
      });
    }
  }

  async sweepExpiredPendingBookings() {
    const stale = await this.prisma.booking.findMany({
      where: {
        status: BookingStatus.PENDING,
        lockExpiresAt: { lt: new Date() },
      },
      select: { id: true },
      take: 100,
    });
    for (const item of stale) {
      await this.expireStaleBooking(item.id);
    }
    return stale.length;
  }

  async getMyBookings(userId: string) {
    return this.prisma.booking.findMany({
      where: { userId },
      include: {
        show: {
          include: {
            movie: {
              select: {
                id: true,
                title: true,
                slug: true,
                posterUrl: true,
                durationMins: true,
                certification: true,
              },
            },
            screen: {
              include: {
                theatre: { select: { id: true, name: true, city: true, address: true } },
              },
            },
          },
        },
        payment: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getBookingById(bookingId: string, userId: string, role: UserRole) {
    let booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        user: { select: { id: true, name: true, email: true } },
        show: {
          include: {
            movie: true,
            screen: { include: { theatre: true } },
          },
        },
        payment: true,
        coupon: true,
      },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (role === UserRole.USER && booking.userId !== userId) {
      throw new ForbiddenException('Access denied');
    }

    if (
      booking.status === BookingStatus.PENDING &&
      booking.lockExpiresAt &&
      booking.lockExpiresAt < new Date()
    ) {
      await this.expireStaleBooking(booking.id);
      booking = { ...booking, status: BookingStatus.EXPIRED };
    }

    const qrImageDataUrl = booking.qrCodeData
      ? await this.ticketService.generateQrDataUrl(booking.qrCodeData)
      : null;

    return {
      ...booking,
      qrImageDataUrl,
      serverNow: new Date().toISOString(),
    };
  }

  async generateTicketPdf(bookingId: string, userId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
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
    if (booking.userId !== userId) throw new ForbiddenException('Access denied');
    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException('E-ticket is only available for confirmed bookings');
    }

    const qrContent =
      booking.qrCodeData ||
      (await this.ticketService.generateQrPayload(
        booking.bookingCode,
        booking.showId,
      ));
    const seats = booking.seatSnapshot as unknown as SeatSnapshotItem[];

    const buffer = await this.ticketService.generatePdfBuffer(
      {
        bookingCode: booking.bookingCode,
        movieTitle: booking.show.movie.title,
        theatreName: booking.show.screen.theatre.name,
        theatreCity: booking.show.screen.theatre.city,
        screenName: booking.show.screen.name,
        showTime: booking.show.startTime,
        format: booking.show.format,
        language: booking.show.language,
        seats,
        totalAmountPaise: booking.totalAmount,
        userName: booking.user.name,
        userEmail: booking.user.email,
      },
      qrContent,
    );

    return { buffer, bookingCode: booking.bookingCode };
  }

  async cancelBooking(bookingId: string, userId: string, reason?: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        show: { include: { movie: true } },
        payment: true,
      },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.userId !== userId) throw new ForbiddenException('Access denied');
    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException('Only confirmed bookings can be cancelled');
    }

    const cutoffMs = CANCELLATION_CUTOFF_HOURS * 60 * 60 * 1000;
    if (booking.show.startTime.getTime() - Date.now() < cutoffMs) {
      throw new BadRequestException(
        `Cancellations are allowed only up to ${CANCELLATION_CUTOFF_HOURS} hours before showtime`,
      );
    }

    // Refund ticket subtotal minus discount (convenience fee non-refundable)
    const refundAmount = Math.max(
      0,
      booking.subtotalAmount - booking.discountAmount,
    );

    if (
      booking.payment &&
      booking.payment.status === PaymentStatus.CAPTURED &&
      booking.payment.providerPaymentId &&
      refundAmount > 0
    ) {
      const provider = this.paymentsService.getActiveProvider();
      await provider.refundPayment(
        booking.payment.providerPaymentId,
        refundAmount,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.bookingSeat.deleteMany({ where: { bookingId: booking.id } });
      if (booking.payment) {
        await tx.payment.update({
          where: { id: booking.payment.id },
          data: { status: PaymentStatus.REFUNDED, refundedAt: new Date() },
        });
      }
      return tx.booking.update({
        where: { id: booking.id },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: reason || 'Cancelled by user',
          refundAmount,
        },
      });
    });

    this.showsGateway.emitSeatsUpdated(booking.showId, {
      showId: booking.showId,
      seatIds: booking.seatIds,
      status: 'AVAILABLE',
    });

    await this.notificationsService.create(
      userId,
      'Booking Cancelled & Refund Initiated',
      `Booking ${booking.bookingCode} for ${booking.show.movie.title} has been cancelled. Refund of ₹${Math.round(refundAmount / 100)} initiated.`,
      NotificationType.REFUND,
      { bookingId: booking.id, refundAmount },
    );

    return updated;
  }

  async validateAndCheckInTicket(
    bookingCode: string,
    actorId: string,
    role: UserRole,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { bookingCode: bookingCode.trim().toUpperCase() },
      include: {
        user: { select: { name: true, email: true } },
        show: {
          include: {
            movie: { select: { title: true } },
            screen: { include: { theatre: true } },
          },
        },
      },
    });
    if (!booking) throw new NotFoundException('Ticket not found');
    if (
      role !== UserRole.SUPER_ADMIN &&
      booking.show.screen.theatre.ownerId !== actorId
    ) {
      throw new ForbiddenException('Ticket belongs to a different theatre');
    }
    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException(
        `Ticket is ${booking.status}, cannot check in`,
      );
    }
    if (booking.checkedInAt) {
      return {
        alreadyCheckedIn: true,
        checkedInAt: booking.checkedInAt,
        booking,
      };
    }

    const updated = await this.prisma.booking.update({
      where: { id: booking.id },
      data: { checkedInAt: new Date() },
      include: {
        user: { select: { name: true, email: true } },
        show: {
          include: {
            movie: { select: { title: true } },
            screen: { include: { theatre: true } },
          },
        },
      },
    });

    return {
      alreadyCheckedIn: false,
      checkedInAt: updated.checkedInAt,
      booking: updated,
    };
  }
}
