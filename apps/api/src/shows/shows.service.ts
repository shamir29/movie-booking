import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus, CreateShowInput, UserRole } from '@lumora/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ShowsService {
  constructor(private readonly prisma: PrismaService) {}

  async findShowtimes(params: {
    movieId: string;
    city?: string;
    date?: string;
  }) {
    const startOfDay = params.date
      ? new Date(`${params.date}T00:00:00.000Z`)
      : new Date();
    const endOfDay = new Date(startOfDay);
    if (params.date) {
      endOfDay.setUTCHours(23, 59, 59, 999);
    } else {
      endOfDay.setDate(endOfDay.getDate() + 7);
    }

    const now = new Date();
    const effectiveStart = startOfDay > now ? startOfDay : now;

    const shows = await this.prisma.show.findMany({
      where: {
        movieId: params.movieId,
        isActive: true,
        startTime: {
          gte: effectiveStart,
          lte: endOfDay,
        },
        screen: {
          theatre: {
            isApproved: true,
            isActive: true,
            ...(params.city
              ? { city: { equals: params.city, mode: 'insensitive' } }
              : {}),
          },
        },
      },
      include: {
        screen: {
          include: {
            theatre: true,
          },
        },
        _count: {
          select: { bookingSeats: true },
        },
      },
      orderBy: { startTime: 'asc' },
    });

    // Group by theatre for clean UI rendering
    const theatreMap = new Map<
      string,
      {
        theatre: {
          id: string;
          name: string;
          city: string;
          address: string;
        };
        shows: {
          id: string;
          startTime: Date;
          endTime: Date;
          format: string;
          language: string;
          screenName: string;
          totalSeats: number;
          bookedSeats: number;
          priceRegular: number;
          pricePremium: number;
          priceRecliner: number;
        }[];
      }
    >();

    for (const s of shows) {
      const t = s.screen.theatre;
      if (!theatreMap.has(t.id)) {
        theatreMap.set(t.id, {
          theatre: {
            id: t.id,
            name: t.name,
            city: t.city,
            address: t.address,
          },
          shows: [],
        });
      }
      theatreMap.get(t.id)!.shows.push({
        id: s.id,
        startTime: s.startTime,
        endTime: s.endTime,
        format: s.format,
        language: s.language,
        screenName: s.screen.name,
        totalSeats: s.screen.totalSeats,
        bookedSeats: s._count.bookingSeats,
        priceRegular: s.priceRegular,
        pricePremium: s.pricePremium,
        priceRecliner: s.priceRecliner,
      });
    }

    return Array.from(theatreMap.values());
  }

  async findByCityAndDate(params: { city?: string; date?: string }) {
    const startOfDay = params.date
      ? new Date(`${params.date}T00:00:00.000Z`)
      : new Date();
    const endOfDay = new Date(startOfDay);
    if (params.date) {
      endOfDay.setUTCHours(23, 59, 59, 999);
    } else {
      endOfDay.setDate(endOfDay.getDate() + 1);
    }

    const now = new Date();
    const effectiveStart = startOfDay > now ? startOfDay : now;

    const shows = await this.prisma.show.findMany({
      where: {
        isActive: true,
        startTime: { gte: effectiveStart, lte: endOfDay },
        screen: {
          theatre: {
            isApproved: true,
            isActive: true,
            ...(params.city
              ? { city: { equals: params.city, mode: 'insensitive' } }
              : {}),
          },
        },
      },
      include: {
        movie: {
          select: {
            id: true,
            title: true,
            slug: true,
            posterUrl: true,
            durationMins: true,
            language: true,
            certification: true,
          },
        },
        screen: {
          include: { theatre: true },
        },
        _count: { select: { bookingSeats: true } },
      },
      orderBy: { startTime: 'asc' },
    });

    const movieMap = new Map<
      string,
      {
        movie: (typeof shows)[number]['movie'];
        theatres: Map<
          string,
          {
            theatre: { id: string; name: string; city: string; address: string };
            shows: {
              id: string;
              startTime: Date;
              format: string;
              screenName: string;
              totalSeats: number;
              bookedSeats: number;
              priceRegular: number;
            }[];
          }
        >;
      }
    >();

    for (const s of shows) {
      if (!movieMap.has(s.movie.id)) {
        movieMap.set(s.movie.id, { movie: s.movie, theatres: new Map() });
      }
      const entry = movieMap.get(s.movie.id)!;
      const t = s.screen.theatre;
      if (!entry.theatres.has(t.id)) {
        entry.theatres.set(t.id, {
          theatre: { id: t.id, name: t.name, city: t.city, address: t.address },
          shows: [],
        });
      }
      entry.theatres.get(t.id)!.shows.push({
        id: s.id,
        startTime: s.startTime,
        format: s.format,
        screenName: s.screen.name,
        totalSeats: s.screen.totalSeats,
        bookedSeats: s._count.bookingSeats,
        priceRegular: s.priceRegular,
      });
    }

    return Array.from(movieMap.values()).map((m) => ({
      movie: m.movie,
      theatres: Array.from(m.theatres.values()),
    }));
  }

  async findOne(id: string) {
    const show = await this.prisma.show.findUnique({
      where: { id },
      include: {
        movie: { include: { genres: true } },
        screen: { include: { theatre: true } },
      },
    });
    if (!show) throw new NotFoundException('Show not found');
    return show;
  }

  async create(actorId: string, role: UserRole, input: CreateShowInput) {
    const [movie, screen] = await Promise.all([
      this.prisma.movie.findUnique({ where: { id: input.movieId } }),
      this.prisma.screen.findUnique({
        where: { id: input.screenId },
        include: { theatre: true },
      }),
    ]);

    if (!movie) throw new NotFoundException('Movie not found');
    if (!screen) throw new NotFoundException('Screen not found');
    if (role !== UserRole.SUPER_ADMIN && screen.theatre.ownerId !== actorId) {
      throw new ForbiddenException('You do not own this screen');
    }

    const startTime = new Date(input.startTime);
    const endTime = new Date(
      startTime.getTime() + movie.durationMins * 60 * 1000,
    );

    // Check overlapping show on the same screen
    const overlap = await this.prisma.show.findFirst({
      where: {
        screenId: input.screenId,
        isActive: true,
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
    });

    if (overlap) {
      throw new BadRequestException(
        'Another show is already scheduled on this screen during this window',
      );
    }

    return this.prisma.show.create({
      data: {
        movieId: input.movieId,
        screenId: input.screenId,
        startTime,
        endTime,
        format: input.format,
        language: input.language,
        priceRegular: input.priceRegular,
        pricePremium: input.pricePremium,
        priceRecliner: input.priceRecliner,
      },
      include: { movie: true, screen: { include: { theatre: true } } },
    });
  }

  async updatePricing(
    id: string,
    actorId: string,
    role: UserRole,
    data: {
      priceRegular?: number;
      pricePremium?: number;
      priceRecliner?: number;
      isActive?: boolean;
    },
  ) {
    const show = await this.prisma.show.findUnique({
      where: { id },
      include: { screen: { include: { theatre: true } } },
    });
    if (!show) throw new NotFoundException('Show not found');
    if (role !== UserRole.SUPER_ADMIN && show.screen.theatre.ownerId !== actorId) {
      throw new ForbiddenException('You do not own this show');
    }

    return this.prisma.show.update({ where: { id }, data });
  }

  async getAdminShows(actorId: string, role: UserRole) {
    const shows = await this.prisma.show.findMany({
      where:
        role === UserRole.SUPER_ADMIN
          ? {}
          : { screen: { theatre: { ownerId: actorId } } },
      include: {
        movie: { select: { id: true, title: true, posterUrl: true } },
        screen: {
          select: {
            id: true,
            name: true,
            totalSeats: true,
            theatre: { select: { id: true, name: true, city: true } },
          },
        },
        bookings: {
          where: { status: BookingStatus.CONFIRMED },
          select: { totalAmount: true, seatIds: true },
        },
        _count: { select: { bookingSeats: true } },
      },
      orderBy: { startTime: 'desc' },
      take: 100,
    });

    return shows.map((s) => {
      const revenue = s.bookings.reduce((sum, b) => sum + b.totalAmount, 0);
      const bookedSeats = s._count.bookingSeats;
      const occupancyPct =
        s.screen.totalSeats > 0
          ? Math.round((bookedSeats / s.screen.totalSeats) * 100)
          : 0;
      return {
        id: s.id,
        startTime: s.startTime,
        endTime: s.endTime,
        format: s.format,
        language: s.language,
        priceRegular: s.priceRegular,
        pricePremium: s.pricePremium,
        priceRecliner: s.priceRecliner,
        isActive: s.isActive,
        movie: s.movie,
        screen: s.screen,
        bookedSeats,
        totalSeats: s.screen.totalSeats,
        occupancyPct,
        revenuePaise: revenue,
      };
    });
  }
}
