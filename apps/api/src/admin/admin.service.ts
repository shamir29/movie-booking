import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingStatus,
  MovieStatus,
  NotificationType,
  PaymentStatus,
  UserRole,
} from '@prisma/client';
import { CreateMovieInput, slugify } from '@lumora/shared';
import { PrismaService } from '../prisma/prisma.service';
import { TmdbService } from '../integrations/tmdb.service';
import { CloudinaryService } from '../integrations/cloudinary.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PaymentsService } from '../payments/payments.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tmdbService: TmdbService,
    private readonly cloudinaryService: CloudinaryService,
    private readonly notificationsService: NotificationsService,
    private readonly paymentsService: PaymentsService,
  ) {}

  async createMovie(input: CreateMovieInput) {
    const baseSlug = slugify(input.title);
    const existingCount = await this.prisma.movie.count({
      where: { slug: { startsWith: baseSlug } },
    });
    const slug = existingCount > 0 ? `${baseSlug}-${existingCount + 1}` : baseSlug;

    const posterUrl = await this.cloudinaryService.uploadImageUrl(
      input.posterUrl,
      'cineverse/posters',
    );
    const backdropUrl = input.backdropUrl
      ? await this.cloudinaryService.uploadImageUrl(
          input.backdropUrl,
          'cineverse/backdrops',
        )
      : undefined;

    return this.prisma.movie.create({
      data: {
        title: input.title,
        slug,
        synopsis: input.synopsis,
        durationMins: input.durationMins,
        language: input.language,
        formats: input.formats,
        certification: input.certification,
        releaseDate: new Date(input.releaseDate),
        posterUrl,
        backdropUrl,
        trailerUrl: input.trailerUrl,
        status: input.status,
        cast: input.cast,
        genres: {
          connect: input.genreIds.map((id) => ({ id })),
        },
      },
      include: { genres: true },
    });
  }

  async updateMovieStatus(id: string, status: MovieStatus) {
    const movie = await this.prisma.movie.findUnique({ where: { id } });
    if (!movie) throw new NotFoundException('Movie not found');

    const updated = await this.prisma.movie.update({
      where: { id },
      data: { status },
      include: { genres: true },
    });

    // Notify wishlisted users if movie becomes NOW_SHOWING
    if (
      movie.status === MovieStatus.UPCOMING &&
      status === MovieStatus.NOW_SHOWING
    ) {
      const wishlists = await this.prisma.wishlist.findMany({
        where: { movieId: id, notifyOnRelease: true, notified: false },
      });
      if (wishlists.length > 0) {
        await this.prisma.notification.createMany({
          data: wishlists.map((w) => ({
            userId: w.userId,
            title: `${movie.title} is Now Showing!`,
            message: `Tickets for ${movie.title} are now open for booking.`,
            type: NotificationType.RELEASE,
            metadata: { movieId: movie.id, slug: movie.slug },
          })),
        });
        await this.prisma.wishlist.updateMany({
          where: { movieId: id },
          data: { notified: true },
        });
      }
    }

    return updated;
  }

  searchTmdb(query: string) {
    return this.tmdbService.searchMovies(query);
  }

  async importFromTmdb(tmdbId: number) {
    const existing = await this.prisma.movie.findUnique({ where: { tmdbId } });
    if (existing) return existing;

    const details = await this.tmdbService.getMovieDetails(tmdbId);
    if (!details) {
      throw new BadRequestException(
        'TMDB movie could not be fetched (check TMDB_API_KEY)',
      );
    }

    const genreIds: string[] = [];
    for (const name of details.genres.length ? details.genres : ['Drama']) {
      const slug = slugify(name);
      const genre = await this.prisma.genre.upsert({
        where: { slug },
        update: {},
        create: { name, slug },
      });
      genreIds.push(genre.id);
    }

    const baseSlug = slugify(details.title);
    const existingSlug = await this.prisma.movie.findUnique({
      where: { slug: baseSlug },
    });

    return this.prisma.movie.create({
      data: {
        tmdbId: details.tmdbId,
        title: details.title,
        slug: existingSlug ? `${baseSlug}-${tmdbId}` : baseSlug,
        synopsis: details.synopsis,
        durationMins: details.durationMins,
        language: details.language,
        formats: ['2D', 'IMAX'],
        certification: 'UA',
        releaseDate: new Date(details.releaseDate),
        posterUrl: details.posterUrl,
        backdropUrl: details.backdropUrl,
        trailerUrl: details.trailerUrl,
        cast: details.cast,
        status: MovieStatus.NOW_SHOWING,
        genres: { connect: genreIds.map((id) => ({ id })) },
      },
      include: { genres: true },
    });
  }

  listTheatres() {
    return this.prisma.theatre.findMany({
      include: {
        owner: { select: { id: true, name: true, email: true } },
        _count: { select: { screens: true } },
      },
      orderBy: [{ isApproved: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async approveTheatre(id: string, isApproved: boolean) {
    const theatre = await this.prisma.theatre.findUnique({ where: { id } });
    if (!theatre) throw new NotFoundException('Theatre not found');
    return this.prisma.theatre.update({
      where: { id },
      data: { isApproved },
    });
  }

  listUsers() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        isEmailVerified: true,
        createdAt: true,
        _count: { select: { bookings: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async moderateUser(
    id: string,
    data: { role?: UserRole; isActive?: boolean },
  ) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return this.prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    });
  }

  listRefundsAndDisputes() {
    return this.prisma.booking.findMany({
      where: {
        status: { in: [BookingStatus.CANCELLED, BookingStatus.CONFIRMED] },
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        show: {
          include: {
            movie: { select: { title: true } },
            screen: { include: { theatre: { select: { name: true } } } },
          },
        },
        payment: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
  }

  async adminRefundBooking(bookingId: string, reason = 'Admin dispute refund') {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { payment: true },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.status === BookingStatus.CANCELLED) {
      return booking;
    }

    const refundAmount = booking.totalAmount;
    if (
      booking.payment &&
      booking.payment.status === PaymentStatus.CAPTURED &&
      booking.payment.providerPaymentId
    ) {
      const provider = this.paymentsService.getActiveProvider();
      await provider.refundPayment(
        booking.payment.providerPaymentId,
        refundAmount,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.bookingSeat.deleteMany({ where: { bookingId } });
      if (booking.payment) {
        await tx.payment.update({
          where: { id: booking.payment.id },
          data: { status: PaymentStatus.REFUNDED, refundedAt: new Date() },
        });
      }
      return tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: reason,
          refundAmount,
        },
      });
    });
  }
}
