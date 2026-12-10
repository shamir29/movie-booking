import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { SeatSnapshotItem } from '@lumora/shared';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../integrations/email.service';
import { TicketService } from '../integrations/ticket.service';
import { BOOKING_EXPIRY_QUEUE, BookingsService } from './bookings.service';
import { PaymentsService, TICKET_QUEUE_NAME } from '../payments/payments.service';

@Processor(BOOKING_EXPIRY_QUEUE)
export class BookingExpiryProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(BookingExpiryProcessor.name);

  constructor(
    private readonly bookingsService: BookingsService,
    private readonly paymentsService: PaymentsService,
    @InjectQueue(BOOKING_EXPIRY_QUEUE) private readonly expiryQueue: Queue,
  ) {
    super();
  }

  async onModuleInit() {
    await this.expiryQueue
      .add(
        'sweep-expired-bookings',
        { bookingId: 'sweep' },
        {
          repeat: { every: 60000 },
          jobId: 'sweep-expired-bookings-cron',
          removeOnComplete: true,
        },
      )
      .catch((err) =>
        this.logger.warn(`Failed to schedule expiry sweep: ${err.message}`),
      );

    await this.expiryQueue
      .add(
        'reconcile-payments-and-bookings',
        { bookingId: 'reconcile' },
        {
          repeat: { every: 60000 },
          jobId: 'reconcile-payments-and-bookings-cron',
          removeOnComplete: true,
        },
      )
      .catch((err) =>
        this.logger.warn(`Failed to schedule reconciliation job: ${err.message}`),
      );
  }

  async process(job: Job<{ bookingId: string }>): Promise<void> {
    if (job.name === 'expire-booking') {
      this.logger.log(`Checking stale booking expiry: ${job.data.bookingId}`);
      await this.bookingsService.expireStaleBooking(job.data.bookingId);
    } else if (job.name === 'sweep-expired-bookings') {
      const count = await this.bookingsService.sweepExpiredPendingBookings();
      if (count > 0) {
        this.logger.log(`Swept ${count} stale pending bookings`);
      }
    } else if (job.name === 'reconcile-payments-and-bookings') {
      const reconciled = await this.paymentsService.reconcileCapturedPayments();
      const swept = await this.bookingsService.sweepExpiredPendingBookings();
      if (reconciled > 0 || swept > 0) {
        this.logger.log(
          `Reconciliation completed: reconciled=${reconciled}, expiredSwept=${swept}`,
        );
      }
    }
  }
}

@Processor(TICKET_QUEUE_NAME)
export class TicketEmailProcessor extends WorkerHost {
  private readonly logger = new Logger(TicketEmailProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly ticketService: TicketService,
  ) {
    super();
  }

  async process(job: Job<{ bookingId: string }>): Promise<void> {
    if (job.name !== 'send-ticket-email') return;

    const booking = await this.prisma.booking.findUnique({
      where: { id: job.data.bookingId },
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
    if (!booking) return;

    const seats = booking.seatSnapshot as unknown as SeatSnapshotItem[];
    const qrContent =
      booking.qrCodeData ||
      (await this.ticketService.generateQrPayload(
        booking.bookingCode,
        booking.showId,
      ));

    const pdfBuffer = await this.ticketService.generatePdfBuffer(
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

    await this.emailService.sendEmail({
      to: booking.user.email,
      subject: `Your CineVerse E-Ticket: ${booking.show.movie.title} (${booking.bookingCode})`,
      html: `
        <div style="font-family:system-ui,sans-serif;background:#07060c;color:#f5f3fa;padding:28px;border-radius:16px;border:1px solid #2a2540;max-width:560px">
          <div style="border-bottom:1px solid #2a2540;padding-bottom:14px;margin-bottom:18px">
            <span style="font-size:22px;font-weight:800;color:#f5f3fa">Cine<span style="color:#ef4444">Verse</span></span>
            <span style="font-size:10px;color:#a9a3bd;margin-left:10px;text-transform:uppercase;letter-spacing:2px">Book • Watch • Enjoy</span>
          </div>
          <h2 style="margin:0 0 8px;color:#34d399">Your Seats Are Reserved</h2>
          <p style="color:#a9a3bd">Hi ${booking.user.name},</p>
          <p style="color:#f5f3fa">Your seats <strong>${seats.map((s) => s.label).join(', ')}</strong> for <strong>${booking.show.movie.title}</strong> at <strong>${booking.show.screen.theatre.name}</strong> are confirmed.</p>
          <p style="color:#f6e2b3;font-weight:700">Booking Code: ${booking.bookingCode}</p>
          <p style="color:#a9a3bd;font-size:13px">Your private screening PDF pass is attached. Scan the QR code upon arrival.</p>
        </div>
      `,
      attachments: [
        {
          filename: `CineVerse-Ticket-${booking.bookingCode}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    });

    this.logger.log(`Sent e-ticket email for booking ${booking.bookingCode}`);
  }
}
