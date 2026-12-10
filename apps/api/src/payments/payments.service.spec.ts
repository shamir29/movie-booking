import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  BookingStatus,
  PaymentProvider,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { createHmac } from 'crypto';
import { MockPaymentProvider } from './mock-payment.provider';
import { RazorpayPaymentProvider } from './razorpay-payment.provider';
import { PaymentsService } from './payments.service';

describe('PaymentsService & Providers', () => {
  const mockConfig = {
    get: jest.fn((key: string) => {
      if (key === 'PAYMENT_PROVIDER') return 'mock';
      if (key === 'RAZORPAY_KEY_SECRET') return 'rzp_test_secret';
      if (key === 'RAZORPAY_WEBHOOK_SECRET') return 'whsec_test_secret';
      return undefined;
    }),
  };

  function createService(overrides?: {
    prisma?: Record<string, unknown>;
    redis?: Record<string, unknown>;
    notif?: Record<string, unknown>;
  }) {
    const mockPrisma = {
      webhookEvent: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'wh-1' }),
      },
      payment: {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockResolvedValue({ id: 'pay-1' }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn(),
      },
      booking: {
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      bookingSeat: {
        count: jest.fn().mockResolvedValue(0),
        createMany: jest.fn(),
      },
      coupon: {
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(),
      ...overrides?.prisma,
    };

    const mockRedis = {
      buildLockValue: jest.fn((u: string, t: string) => `${u}:${t}`),
      extendSeatLocks: jest.fn().mockResolvedValue(true),
      verifySeatLocks: jest.fn().mockResolvedValue('VALID'),
      acquireSeatLocks: jest.fn().mockResolvedValue(true),
      releaseSeatLocks: jest.fn().mockResolvedValue(1),
      forceReleaseSeatLock: jest.fn().mockResolvedValue(undefined),
      ...overrides?.redis,
    };

    const mockTicket = {
      generateQrPayload: jest.fn().mockResolvedValue('qr-json'),
    };
    const mockNotif = {
      create: jest.fn().mockResolvedValue(undefined),
      ...overrides?.notif,
    };
    const mockGateway = { emitSeatsUpdated: jest.fn() };
    const mockQueue = { add: jest.fn().mockResolvedValue(undefined) };

    const service = new PaymentsService(
      mockPrisma as never,
      mockRedis as never,
      mockConfig as never,
      new MockPaymentProvider(mockConfig as never),
      new RazorpayPaymentProvider(mockConfig as never),
      mockTicket as never,
      mockNotif as never,
      mockGateway as never,
      mockQueue as never,
    );

    return { service, mockPrisma, mockRedis, mockNotif, mockGateway, mockQueue };
  }

  it('verifies Razorpay HMAC payment and webhook signatures accurately', () => {
    const provider = new RazorpayPaymentProvider(mockConfig as never);
    const orderId = 'order_123';
    const paymentId = 'pay_456';
    const sig = createHmac('sha256', 'rzp_test_secret')
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    expect(provider.verifyPayment(orderId, paymentId, sig)).toBe(true);
    expect(provider.verifyPayment(orderId, paymentId, 'tampered')).toBe(false);

    const rawBody = JSON.stringify({ event: 'payment.captured' });
    const whSig = createHmac('sha256', 'whsec_test_secret')
      .update(rawBody)
      .digest('hex');
    expect(provider.verifyWebhookSignature(rawBody, whSig)).toBe(true);
    expect(provider.verifyWebhookSignature(rawBody, 'bad')).toBe(false);
  });

  it('handles webhook idempotency, out-of-order failed events, and P2002 double-booking conflicts', async () => {
    const { service, mockPrisma } = createService();

    // Rejects invalid webhook signature
    await expect(
      service.handleWebhook('{}', 'invalid', { event: 'payment.captured' }),
    ).rejects.toThrow(BadRequestException);

    // Idempotent duplicate webhook returns early via WebhookEvent
    const rawCaptured = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_1',
            order_id: 'ord_1',
            amount: 1000,
            status: 'captured',
          },
        },
      },
    });
    const sigCaptured = createHmac('sha256', 'whsec_test_secret')
      .update(rawCaptured)
      .digest('hex');

    (mockPrisma.webhookEvent as { findUnique: jest.Mock }).findUnique.mockResolvedValueOnce({
      id: 'wh-dup',
    });
    const dupRes = await service.handleWebhook(
      rawCaptured,
      sigCaptured,
      JSON.parse(rawCaptured),
    );
    expect(dupRes).toEqual({ received: true, idempotent: true });

    // Out-of-order payment.failed after CONFIRMED is ignored cleanly
    const rawFailed = JSON.stringify({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_1',
            order_id: 'ord_1',
            amount: 1000,
            status: 'failed',
          },
        },
      },
    });
    const sigFailed = createHmac('sha256', 'whsec_test_secret')
      .update(rawFailed)
      .digest('hex');
    (mockPrisma.webhookEvent as { findUnique: jest.Mock }).findUnique.mockResolvedValueOnce(
      null,
    );
    (mockPrisma.payment as { findUnique: jest.Mock }).findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'pay-db-1',
        provider: PaymentProvider.RAZORPAY,
        status: PaymentStatus.CAPTURED,
        booking: { id: 'b-confirmed', status: BookingStatus.CONFIRMED },
      });

    const outOfOrder = await service.handleWebhook(
      rawFailed,
      sigFailed,
      JSON.parse(rawFailed),
    );
    expect(outOfOrder).toEqual({ received: true, ignoredOutOfOrder: true });

    // P2002 unique constraint maps cleanly to ConflictException (409)
    (mockPrisma.booking as { findUnique: jest.Mock }).findUnique.mockResolvedValueOnce({
      id: 'b-1',
      bookingCode: 'LUM-1',
      userId: 'u-1',
      showId: 's-1',
      lockToken: 'tok-1',
      totalAmount: 20000,
      status: BookingStatus.PENDING,
      seatIds: ['seat-1'],
      seatSnapshot: [{ seatId: 'seat-1', label: 'A1', price: 20000 }],
      show: { movie: { title: 'Dune' } },
      payment: {
        id: 'pay-db-2',
        provider: PaymentProvider.MOCK,
        status: PaymentStatus.CREATED,
        providerPaymentId: null,
      },
    });
    (mockPrisma.$transaction as jest.Mock).mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique violation', {
        code: 'P2002',
        clientVersion: '5.22.0',
      }),
    );

    await expect(
      service.finalizeConfirmedBooking({
        bookingId: 'b-1',
        providerOrderId: 'ord-1',
        providerPaymentId: 'pay-1',
        providerSignature: 'sig',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('auto-refunds and notifies user if lock expired and seats were taken by another guest', async () => {
    const mockTx = jest.fn().mockResolvedValue([]);
    const { service, mockPrisma, mockNotif } = createService({
      prisma: {
        webhookEvent: { findUnique: jest.fn(), create: jest.fn() },
        booking: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'b-expired-taken',
            bookingCode: 'LUM-TAKEN',
            userId: 'u-1',
            showId: 's-1',
            lockToken: 'tok-expired',
            totalAmount: 30000,
            status: BookingStatus.PENDING,
            seatIds: ['seat-1'],
            seatSnapshot: [{ seatId: 'seat-1', label: 'A1', price: 30000 }],
            show: { movie: { title: 'Dune: Part Two' } },
            payment: {
              id: 'pay-captured',
              provider: PaymentProvider.MOCK,
              status: PaymentStatus.CREATED,
              providerPaymentId: null,
            },
          }),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        payment: {
          update: jest.fn().mockResolvedValue({ id: 'pay-captured' }),
        },
        $transaction: mockTx,
      },
      redis: {
        verifySeatLocks: jest.fn().mockResolvedValue('TAKEN'),
      },
    });

    await expect(
      service.finalizeConfirmedBooking({
        bookingId: 'b-expired-taken',
        providerOrderId: 'ord-1',
        providerPaymentId: 'pay_mock_99',
        providerSignature: 'sig',
        isCapturedPayment: true,
      }),
    ).rejects.toThrow(ConflictException);

    expect(mockPrisma.payment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: PaymentStatus.REFUNDED }),
      }),
    );
    expect(mockNotif.create).toHaveBeenCalled();
  });

  it('re-acquires free seats if lock expired before confirm and heals captured-but-unconfirmed payments in reconciliation', async () => {
    const txObj = {
      booking: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'b-heal',
          status: BookingStatus.CONFIRMED,
        }),
      },
      bookingSeat: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
      payment: { update: jest.fn().mockResolvedValue({ id: 'pay-heal' }) },
      coupon: { findUnique: jest.fn(), updateMany: jest.fn() },
    };

    const { service, mockRedis, mockPrisma } = createService({
      prisma: {
        payment: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'pay-heal',
              bookingId: 'b-heal',
              providerOrderId: 'ord_heal',
              providerPaymentId: 'pay_mock_heal',
              providerSignature: 'sig',
            },
          ]),
        },
        booking: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'b-heal',
            bookingCode: 'LUM-HEAL',
            userId: 'u-1',
            showId: 's-1',
            lockToken: 'tok-old',
            totalAmount: 25000,
            status: BookingStatus.EXPIRED,
            seatIds: ['seat-1'],
            seatSnapshot: [{ seatId: 'seat-1', label: 'A1', price: 25000 }],
            show: { movie: { title: 'Chhaava' } },
            payment: {
              id: 'pay-heal',
              provider: PaymentProvider.MOCK,
              status: PaymentStatus.CAPTURED,
              providerPaymentId: 'pay_mock_heal',
            },
          }),
        },
        bookingSeat: { count: jest.fn().mockResolvedValue(0) },
        $transaction: jest.fn((cb: (tx: typeof txObj) => unknown) => cb(txObj)),
      },
      redis: {
        verifySeatLocks: jest.fn().mockResolvedValue('EXPIRED'),
        acquireSeatLocks: jest.fn().mockResolvedValue(true),
      },
    });

    const reconciledCount = await service.reconcileCapturedPayments();
    expect(reconciledCount).toBe(1);
    expect(mockRedis.acquireSeatLocks).toHaveBeenCalled();
    expect(txObj.bookingSeat.createMany).toHaveBeenCalled();
    expect(mockPrisma.bookingSeat.count).toHaveBeenCalled();
  });

  it('BUG-09 regression: reuses existing FAILED payment row and extends lock TTL when retrying createOrderForBooking', async () => {
    const { service, mockPrisma, mockRedis } = createService({
      prisma: {
        booking: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'b-retry',
            bookingCode: 'LUM-RETRY',
            userId: 'u-1',
            showId: 's-1',
            lockToken: 'tok-retry',
            seatIds: ['seat-1'],
            status: BookingStatus.PENDING,
            totalAmount: 25000,
            lockExpiresAt: new Date(Date.now() + 60000),
            payment: {
              id: 'pay-old',
              status: PaymentStatus.FAILED,
              providerOrderId: 'ord_old',
            },
          }),
          update: jest.fn().mockResolvedValue({ id: 'b-retry' }),
        },
        payment: {
          update: jest.fn().mockResolvedValue({
            id: 'pay-old',
            providerOrderId: 'order_mock_new',
            amount: 25000,
            currency: 'INR',
            provider: PaymentProvider.MOCK,
          }),
          create: jest.fn(),
        },
      },
    });

    const order = await service.createOrderForBooking('b-retry', 'u-1');
    expect(mockRedis.extendSeatLocks).toHaveBeenCalledWith(
      's-1',
      ['seat-1'],
      'u-1:tok-retry',
      300,
    );
    expect(mockPrisma.payment.create).not.toHaveBeenCalled();
    expect(mockPrisma.payment.update).toHaveBeenCalled();
    expect(order.paymentId).toBe('pay-old');
  });
});