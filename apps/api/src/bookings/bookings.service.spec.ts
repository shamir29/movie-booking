import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { BookingStatus, PaymentStatus, SeatCategory } from '@prisma/client';
import { BookingsService } from './bookings.service';

describe('BookingsService', () => {
  const mockPrisma = {
    booking: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    bookingSeat: {
      deleteMany: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    },
    payment: {
      update: jest.fn(),
    },
    show: {
      findUnique: jest.fn(),
    },
    coupon: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  mockPrisma.$transaction.mockImplementation(
    async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma),
  );

  const mockRedis = {
    acquireSeatLock: jest.fn(),
    acquireSeatLocks: jest.fn().mockResolvedValue(true),
    releaseSeatLock: jest.fn().mockResolvedValue(true),
    releaseSeatLocks: jest.fn().mockResolvedValue(1),
    extendSeatLocks: jest.fn().mockResolvedValue(true),
    verifySeatLocks: jest.fn().mockResolvedValue('VALID'),
    forceReleaseSeatLock: jest.fn().mockResolvedValue(undefined),
    buildLockValue: jest.fn(
      (userId: string, token: string) => `${userId}:${token}`,
    ),
    extractLockUserId: jest.fn((raw: string | null) =>
      raw ? raw.split(':')[0] : null,
    ),
    seatLockKey: jest.fn(
      (showId: string, seatId: string) => `show:${showId}:seat:${seatId}`,
    ),
    client: {
      status: 'ready',
      get: jest.fn(),
      expire: jest.fn(),
    },
  };

  const mockTicketService = { generateQrPayload: jest.fn() };
  const mockNotifications = { create: jest.fn().mockResolvedValue(undefined) };
  const mockGateway = { emitSeatsUpdated: jest.fn() };
  const mockRefundPayment = jest
    .fn()
    .mockResolvedValue({ refundId: 'rfnd_1', status: 'processed' });
  const mockPayments = {
    getActiveProvider: jest.fn(() => ({ refundPayment: mockRefundPayment })),
  };
  const mockQueue = { add: jest.fn().mockResolvedValue(undefined) };

  let service: BookingsService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.booking.findMany.mockResolvedValue([]);
    mockPrisma.booking.updateMany.mockResolvedValue({ count: 1 });
    mockRedis.acquireSeatLocks.mockResolvedValue(true);
    mockRedis.releaseSeatLocks.mockResolvedValue(1);
    service = new BookingsService(
      mockPrisma as never,
      mockRedis as never,
      mockTicketService as never,
      mockNotifications as never,
      mockGateway as never,
      mockPayments as never,
      mockQueue as never,
    );
  });

  it('acquires atomic Redis seat locks with unique lockToken and creates a PENDING booking', async () => {
    const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
    mockPrisma.show.findUnique.mockResolvedValue({
      id: 'show-1',
      isActive: true,
      startTime: futureDate,
      priceRegular: 20000,
      pricePremium: 35000,
      priceRecliner: 50000,
      screen: {
        theatre: { isApproved: true, isActive: true },
        seats: [
          {
            id: 'seat-1',
            row: 'A',
            number: 1,
            label: 'A1',
            category: SeatCategory.RECLINER,
          },
        ],
      },
      bookingSeats: [],
    });
    mockPrisma.booking.create.mockResolvedValue({
      id: 'booking-1',
      bookingCode: 'LUM-ABC123',
      subtotalAmount: 50000,
      convenienceFee: 5000,
      totalAmount: 55000,
    });

    const result = await service.lockSeatsAndCreateBooking('user-1', {
      showId: 'show-1',
      seatIds: ['seat-1'],
    });

    expect(mockRedis.acquireSeatLocks).toHaveBeenCalledWith(
      'show-1',
      ['seat-1'],
      expect.stringMatching(/^user-1:[a-f0-9]{32}$/),
      300,
    );
    expect(mockPrisma.booking.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lockToken: expect.stringMatching(/^[a-f0-9]{32}$/),
        }),
      }),
    );
    expect(mockGateway.emitSeatsUpdated).toHaveBeenCalledWith('show-1', {
      showId: 'show-1',
      seatIds: ['seat-1'],
      status: 'LOCKED',
      lockedByUserId: 'user-1',
    });
    expect(result.totalAmount).toBe(55000);
  });

  it('rejects partial multi-seat locks all-or-nothing and rolls back Redis locks if DB fails post-lock', async () => {
    const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
    mockPrisma.show.findUnique.mockResolvedValue({
      id: 'show-1',
      isActive: true,
      startTime: futureDate,
      priceRegular: 20000,
      pricePremium: 35000,
      priceRecliner: 50000,
      screen: {
        theatre: { isApproved: true, isActive: true },
        seats: [
          {
            id: 'seat-1',
            row: 'A',
            number: 1,
            label: 'A1',
            category: SeatCategory.REGULAR,
          },
          {
            id: 'seat-2',
            row: 'A',
            number: 2,
            label: 'A2',
            category: SeatCategory.REGULAR,
          },
        ],
      },
      bookingSeats: [],
    });

    // Case 1: Lua multi-lock returns false -> ConflictException cleanly
    mockRedis.acquireSeatLocks.mockResolvedValueOnce(false);
    await expect(
      service.lockSeatsAndCreateBooking('user-1', {
        showId: 'show-1',
        seatIds: ['seat-1', 'seat-2'],
      }),
    ).rejects.toThrow(ConflictException);

    // Case 2: Redis acquired both seats, DB write fails -> batch release roll back runs
    mockPrisma.show.findUnique.mockResolvedValueOnce({
      id: 'show-1',
      isActive: true,
      startTime: futureDate,
      priceRegular: 20000,
      pricePremium: 35000,
      priceRecliner: 50000,
      screen: {
        theatre: { isApproved: true, isActive: true },
        seats: [
          {
            id: 'seat-1',
            row: 'A',
            number: 1,
            label: 'A1',
            category: SeatCategory.REGULAR,
          },
          {
            id: 'seat-2',
            row: 'A',
            number: 2,
            label: 'A2',
            category: SeatCategory.REGULAR,
          },
        ],
      },
      bookingSeats: [],
    });
    mockRedis.acquireSeatLocks.mockResolvedValueOnce(true);
    mockPrisma.booking.create.mockRejectedValueOnce(new Error('DB transient failure'));

    await expect(
      service.lockSeatsAndCreateBooking('user-1', {
        showId: 'show-1',
        seatIds: ['seat-1', 'seat-2'],
      }),
    ).rejects.toThrow('DB transient failure');

    expect(mockRedis.releaseSeatLocks).toHaveBeenCalledWith(
      'show-1',
      ['seat-1', 'seat-2'],
      expect.stringMatching(/^user-1:[a-f0-9]{32}$/),
    );
  });

  it('fails closed with 503 ServiceUnavailableException when Redis is unavailable', async () => {
    const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
    mockPrisma.show.findUnique.mockResolvedValueOnce({
      id: 'show-1',
      isActive: true,
      startTime: futureDate,
      priceRegular: 20000,
      pricePremium: 35000,
      priceRecliner: 50000,
      screen: {
        theatre: { isApproved: true, isActive: true },
        seats: [
          {
            id: 'seat-1',
            row: 'A',
            number: 1,
            label: 'A1',
            category: SeatCategory.REGULAR,
          },
        ],
      },
      bookingSeats: [],
    });
    mockRedis.acquireSeatLocks.mockRejectedValueOnce(
      new ServiceUnavailableException('Seat locking service unavailable'),
    );

    await expect(
      service.lockSeatsAndCreateBooking('user-1', {
        showId: 'show-1',
        seatIds: ['seat-1'],
      }),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(mockPrisma.booking.create).not.toHaveBeenCalled();
  });

  it('rejects cancellation within 2 hours of showtime and refunds >2h cancellations', async () => {
    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      id: 'b-soon',
      bookingCode: 'LUM-SOON',
      userId: 'user-1',
      showId: 'show-1',
      status: BookingStatus.CONFIRMED,
      subtotalAmount: 40000,
      discountAmount: 0,
      seatIds: ['seat-1'],
      show: {
        startTime: new Date(Date.now() + 60 * 60 * 1000),
        movie: { title: 'Dune' },
      },
    });

    await expect(service.cancelBooking('b-soon', 'user-1')).rejects.toThrow(
      BadRequestException,
    );

    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      id: 'b-ok',
      bookingCode: 'LUM-OK',
      userId: 'user-1',
      showId: 'show-1',
      status: BookingStatus.CONFIRMED,
      subtotalAmount: 40000,
      discountAmount: 5000,
      seatIds: ['seat-1'],
      show: {
        startTime: new Date(Date.now() + 5 * 60 * 60 * 1000),
        movie: { title: 'Dune' },
      },
      payment: {
        id: 'pay-db-1',
        status: PaymentStatus.CAPTURED,
        providerPaymentId: 'pay_mock_1',
      },
    });
    mockPrisma.booking.update.mockResolvedValueOnce({
      id: 'b-ok',
      status: BookingStatus.CANCELLED,
      refundAmount: 35000,
    });

    const cancelled = await service.cancelBooking('b-ok', 'user-1');
    expect(mockRefundPayment).toHaveBeenCalledWith('pay_mock_1', 35000);
    expect(mockPrisma.bookingSeat.deleteMany).toHaveBeenCalledWith({
      where: { bookingId: 'b-ok' },
    });
    expect(mockGateway.emitSeatsUpdated).toHaveBeenCalledWith('show-1', {
      showId: 'show-1',
      seatIds: ['seat-1'],
      status: 'AVAILABLE',
    });
    expect(cancelled.refundAmount).toBe(35000);
  });

  it('BUG-06 regression: rejects locking seats for an unapproved theatre show', async () => {
    mockPrisma.show.findUnique.mockResolvedValueOnce({
      id: 'show-unapproved',
      isActive: true,
      startTime: new Date(Date.now() + 3600 * 1000),
      screen: {
        theatre: { isApproved: false, isActive: true },
        seats: [
          {
            id: 'seat-1',
            row: 'A',
            number: 1,
            label: 'A1',
            category: SeatCategory.REGULAR,
          },
        ],
      },
      bookingSeats: [],
    });

    await expect(
      service.lockSeatsAndCreateBooking('user-1', {
        showId: 'show-unapproved',
        seatIds: ['seat-1'],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('BUG-05 regression: expireStaleBooking releases only old lockToken and skips bookings whose TTL was extended', async () => {
    // Extended booking (lockExpiresAt in future) must NOT expire
    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      id: 'extended-booking',
      userId: 'user-1',
      showId: 'show-1',
      status: BookingStatus.PENDING,
      lockToken: 'tok-ext',
      lockExpiresAt: new Date(Date.now() + 120000),
      seatIds: ['seat-1'],
    });
    await service.expireStaleBooking('extended-booking');
    expect(mockPrisma.booking.updateMany).not.toHaveBeenCalled();

    // Expired old booking uses exact lockToken for release and does not emit AVAILABLE for newer seats
    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      id: 'old-pending',
      userId: 'user-1',
      showId: 'show-1',
      status: BookingStatus.PENDING,
      lockToken: 'tok-old',
      lockExpiresAt: new Date(Date.now() - 1000),
      seatIds: ['seat-1', 'seat-2'],
    });
    mockPrisma.booking.updateMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.booking.findFirst.mockResolvedValueOnce({
      id: 'newer-pending',
      seatIds: ['seat-1'],
    });

    await service.expireStaleBooking('old-pending');

    expect(mockRedis.releaseSeatLocks).toHaveBeenCalledWith(
      'show-1',
      ['seat-1', 'seat-2'],
      'user-1:tok-old',
    );
    expect(mockGateway.emitSeatsUpdated).toHaveBeenCalledWith('show-1', {
      showId: 'show-1',
      seatIds: ['seat-2'],
      status: 'AVAILABLE',
    });
  });

  it('BUG-08 regression: getBookingById returns serverNow and expires stale PENDING bookings', async () => {
    mockTicketService.generateQrPayload.mockResolvedValue('qr');
    mockPrisma.booking.findUnique
      .mockResolvedValueOnce({
        id: 'b-expired',
        userId: 'user-1',
        showId: 'show-1',
        status: BookingStatus.PENDING,
        seatIds: ['seat-1'],
        lockExpiresAt: new Date(Date.now() - 5000),
        qrCodeData: null,
        show: { movie: {}, screen: { theatre: {} } },
        user: { id: 'user-1', name: 'Test', email: 't@t.com' },
      })
      .mockResolvedValueOnce({
        id: 'b-expired',
        userId: 'user-1',
        showId: 'show-1',
        status: BookingStatus.PENDING,
        lockToken: 'tok-exp',
        lockExpiresAt: new Date(Date.now() - 5000),
        seatIds: ['seat-1'],
      });
    mockPrisma.booking.updateMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.booking.findFirst.mockResolvedValueOnce(null);

    const res = await service.getBookingById(
      'b-expired',
      'user-1',
      'USER' as never,
    );
    expect(res.status).toBe(BookingStatus.EXPIRED);
    expect(typeof res.serverNow).toBe('string');
  });
});