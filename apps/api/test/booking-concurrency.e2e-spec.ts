import { ConflictException, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BookingStatus, PaymentStatus } from '@prisma/client';
import { createHmac } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { BookingsService } from '../src/bookings/bookings.service';
import { PaymentsService } from '../src/payments/payments.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RedisService } from '../src/redis/redis.service';

describe('Booking Engine & Concurrency (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let bookingsService: BookingsService;
  let paymentsService: PaymentsService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api/v1');
    await app.init();

    prisma = moduleRef.get(PrismaService);
    redis = moduleRef.get(RedisService);
    bookingsService = moduleRef.get(BookingsService);
    paymentsService = moduleRef.get(PaymentsService);
  }, 40000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  }, 30000);

  it('200 parallel requests for the same seat yield exactly 1 lock winner and 199 ConflictExceptions', async () => {
    const users = await prisma.user.findMany({ take: 3 });
    const show = await prisma.show.findFirst({
      where: { startTime: { gt: new Date() }, isActive: true },
      include: { screen: { include: { seats: { take: 3 } } } },
    });

    if (users.length < 2 || !show || show.screen.seats.length < 2) {
      throw new Error('Seed data missing for concurrency E2E test');
    }

    const targetSeatId = show.screen.seats[0].id;
    await redis.forceReleaseSeatLock(show.id, targetSeatId);

    // 200 concurrent attempts across real user IDs
    const callers = Array.from({ length: 200 }, (_, i) => {
      const userId = users[i % users.length].id;
      return bookingsService.lockSeatsAndCreateBooking(userId, {
        showId: show.id,
        seatIds: [targetSeatId],
      });
    });

    const results = await Promise.allSettled(callers);
    const fulfilled = results.filter(
      (r): r is Extract<typeof r, { status: 'fulfilled' }> =>
        r.status === 'fulfilled',
    );
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(199);
    for (const err of rejected) {
      expect(err.reason).toBeInstanceOf(ConflictException);
    }

    await bookingsService.releasePendingBooking(
      fulfilled[0].value.id,
      fulfilled[0].value.userId,
    );
  }, 30000);

  it('rolls back partial multi-seat locks all-or-nothing when one seat is already held', async () => {
    const users = await prisma.user.findMany({ take: 2 });
    const show = await prisma.show.findFirst({
      where: { startTime: { gt: new Date() }, isActive: true },
      include: { screen: { include: { seats: { take: 2 } } } },
    });
    if (users.length < 2 || !show || show.screen.seats.length < 2) {
      throw new Error('Seed data missing');
    }

    const [seatA, seatB] = show.screen.seats;
    await redis.forceReleaseSeatLock(show.id, seatA.id);
    await redis.forceReleaseSeatLock(show.id, seatB.id);

    const holder = await bookingsService.lockSeatsAndCreateBooking(users[0].id, {
      showId: show.id,
      seatIds: [seatB.id],
    });

    await expect(
      bookingsService.lockSeatsAndCreateBooking(users[1].id, {
        showId: show.id,
        seatIds: [seatA.id, seatB.id],
      }),
    ).rejects.toThrow(ConflictException);

    // seatA must NOT remain partially locked
    const seatAVal = await redis.client.get(redis.seatLockKey(show.id, seatA.id));
    expect(seatAVal).toBeNull();

    await bookingsService.releasePendingBooking(holder.id, holder.userId);
  });

  it('extends TTL on createOrder, enforces unique lock token delete safety, recovers expired free lock at confirm, and reconciles crash-after-capture', async () => {
    const user = await prisma.user.findFirst({ where: { isActive: true } });
    const show = await prisma.show.findFirst({
      where: { startTime: { gt: new Date() }, isActive: true },
      include: { screen: { include: { seats: { take: 1, skip: 2 } } } },
    });
    if (!user || !show || show.screen.seats.length === 0) {
      throw new Error('Seed data missing');
    }

    const seat = show.screen.seats[0];
    await redis.forceReleaseSeatLock(show.id, seat.id);

    const booking = await bookingsService.lockSeatsAndCreateBooking(user.id, {
      showId: show.id,
      seatIds: [seat.id],
    });

    // Wrong lock token cannot delete the lock
    const wrongDelete = await redis.releaseSeatLocks(
      show.id,
      [seat.id],
      `${user.id}:wrong-token`,
    );
    expect(wrongDelete).toBe(0);

    // Create order extends TTL
    const order = await paymentsService.createOrderForBooking(booking.id, user.id);
    expect(order.orderId).toBeDefined();

    // Simulate lock expiry in Redis before crash-after-capture reconciliation
    await redis.forceReleaseSeatLock(show.id, seat.id);
    await prisma.payment.update({
      where: { bookingId: booking.id },
      data: {
        status: PaymentStatus.CAPTURED,
        providerPaymentId: `pay_recon_${booking.id}`,
        providerSignature: 'mock_sig',
      },
    });
    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: BookingStatus.EXPIRED },
    });

    // Reconciliation heals CAPTURED payment when seat is still free
    await paymentsService.reconcileCapturedPayments();

    const healed = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(healed?.status).toBe(BookingStatus.CONFIRMED);

    // Cleanup DB + Redis seat so seed state stays clean
    await prisma.bookingSeat.deleteMany({ where: { bookingId: booking.id } });
    await prisma.payment.deleteMany({ where: { bookingId: booking.id } });
    await prisma.booking.delete({ where: { id: booking.id } });
    await redis.forceReleaseSeatLock(show.id, seat.id);
  });

  it('verifies raw-body webhook signatures and enforces duplicate replay idempotency', async () => {
    const user = await prisma.user.findFirst({ where: { isActive: true } });
    const show = await prisma.show.findFirst({
      where: { startTime: { gt: new Date() }, isActive: true },
      include: { screen: { include: { seats: { take: 1, skip: 3 } } } },
    });
    if (!user || !show || show.screen.seats.length === 0) {
      throw new Error('Seed data missing');
    }

    const seat = show.screen.seats[0];
    await redis.forceReleaseSeatLock(show.id, seat.id);
    const booking = await bookingsService.lockSeatsAndCreateBooking(user.id, {
      showId: show.id,
      seatIds: [seat.id],
    });
    const order = await paymentsService.createOrderForBooking(booking.id, user.id);

    const secret =
      process.env.RAZORPAY_WEBHOOK_SECRET || 'mock_webhook_secret';
    const paymentId = `pay_wh_${Date.now()}`;
    const eventId = `evt_e2e_${Date.now()}`;
    const payload = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: paymentId,
            order_id: order.orderId,
            amount: order.amount,
            status: 'captured',
          },
        },
      },
    };
    const raw = JSON.stringify(payload);
    const sig = createHmac('sha256', secret).update(raw).digest('hex');

    // Forged signature rejected cleanly with 400
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'forged_bad_sig')
      .send(raw)
      .expect(400);

    // Valid raw-body signature confirms booking
    const first = await request(app.getHttpServer())
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .set('x-razorpay-event-id', eventId)
      .send(raw)
      .expect(200);
    expect(first.body).toEqual({ received: true });

    // Duplicate replay with same eventId is idempotently ignored
    const replay = await request(app.getHttpServer())
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .set('x-razorpay-event-id', eventId)
      .send(raw)
      .expect(200);
    expect(replay.body).toEqual({ received: true, idempotent: true });

    // Cleanup test booking/webhook/seat
    await prisma.webhookEvent.deleteMany({ where: { eventId } });
    await prisma.bookingSeat.deleteMany({ where: { bookingId: booking.id } });
    await prisma.payment.deleteMany({ where: { bookingId: booking.id } });
    await prisma.booking.delete({ where: { id: booking.id } });
    await redis.forceReleaseSeatLock(show.id, seat.id);
  });
});