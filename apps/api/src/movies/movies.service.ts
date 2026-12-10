import { Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus, MovieStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

export interface MovieFilterQuery {
  status?: MovieStatus;
  genre?: string;
  language?: string;
  format?: string;
  minRating?: number;
  search?: string;
}

@Injectable()
export class MoviesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async findAll(query: MovieFilterQuery) {
    const where: Prisma.MovieWhereInput = {};
    if (query.status) {
      where.status = query.status;
    } else {
      where.status = { not: MovieStatus.ARCHIVED };
    }
    if (query.language) {
      where.language = { equals: query.language, mode: 'insensitive' };
    }
    if (query.format) {
      where.formats = { has: query.format };
    }
    if (query.minRating !== undefined && !Number.isNaN(query.minRating)) {
      where.ratingAvg = { gte: query.minRating };
    }
    if (query.genre) {
      where.genres = { some: { slug: query.genre } };
    }
    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { synopsis: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    return this.prisma.movie.findMany({
      where,
      include: { genres: true },
      orderBy: [{ status: 'asc' }, { releaseDate: 'desc' }],
    });
  }

  async findOne(idOrSlug: string) {
    const movie = await this.prisma.movie.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
      include: {
        genres: true,
        reviews: {
          include: {
            user: { select: { id: true, name: true, avatarUrl: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });
    if (!movie) {
      throw new NotFoundException('Movie not found');
    }
    return movie;
  }

  async getGenres() {
    const cacheKey = 'movies:genres';
    const cached = await this.redis.getJson<{ id: string; name: string; slug: string }[]>(cacheKey).catch(() => null);
    if (cached) return cached;

    const genres = await this.prisma.genre.findMany({ orderBy: { name: 'asc' } });
    await this.redis.setJson(cacheKey, genres, 300).catch(() => undefined);
    return genres;
  }

  async getCities() {
    const theatres = await this.prisma.theatre.findMany({
      where: { isApproved: true, isActive: true },
      select: { city: true },
      distinct: ['city'],
      orderBy: { city: 'asc' },
    });
    return theatres.map((t) => t.city);
  }

  async getLivePulse() {
    const cacheKey = 'movies:live-pulse';
    const cached = await this.redis.getJson<Record<string, unknown>>(cacheKey).catch(() => null);
    if (cached) return cached;

    const now = new Date();
    const next24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const [
      cities,
      activeTheatres,
      nowShowingCount,
      upcomingCount,
      showsNext24h,
      confirmedAgg,
      activeShows,
    ] = await Promise.all([
      this.getCities(),
      this.prisma.theatre.count({ where: { isApproved: true, isActive: true } }),
      this.prisma.movie.count({ where: { status: MovieStatus.NOW_SHOWING } }),
      this.prisma.movie.count({ where: { status: MovieStatus.UPCOMING } }),
      this.prisma.show.count({
        where: { isActive: true, startTime: { gte: now, lte: next24h } },
      }),
      this.prisma.booking.findMany({
        where: { status: BookingStatus.CONFIRMED },
        select: { totalAmount: true, seatIds: true },
      }),
      this.prisma.show.findMany({
        where: { isActive: true, startTime: { gte: now } },
        select: {
          movieId: true,
          movie: { select: { id: true, title: true, slug: true, posterUrl: true, ratingAvg: true } },
          screen: { select: { totalSeats: true } },
          _count: { select: { bookingSeats: true } },
        },
        take: 150,
      }),
    ]);

    const confirmedTicketsCount = confirmedAgg.reduce(
      (sum, b) => sum + b.seatIds.length,
      0,
    );
    const totalRevenuePaise = confirmedAgg.reduce(
      (sum, b) => sum + b.totalAmount,
      0,
    );

    const moviePulseMap = new Map<
      string,
      {
        id: string;
        title: string;
        slug: string;
        posterUrl: string;
        ratingAvg: number;
        activeShowCount: number;
        bookedSeats: number;
        totalCapacity: number;
      }
    >();

    for (const s of activeShows) {
      const m = s.movie;
      const entry = moviePulseMap.get(m.id) || {
        id: m.id,
        title: m.title,
        slug: m.slug,
        posterUrl: m.posterUrl,
        ratingAvg: m.ratingAvg,
        activeShowCount: 0,
        bookedSeats: 0,
        totalCapacity: 0,
      };
      entry.activeShowCount += 1;
      entry.bookedSeats += s._count.bookingSeats;
      entry.totalCapacity += s.screen.totalSeats;
      moviePulseMap.set(m.id, entry);
    }

    const hottestMovies = Array.from(moviePulseMap.values())
      .map((m) => ({
        ...m,
        fillPct:
          m.totalCapacity > 0
            ? Math.min(100, Math.round((m.bookedSeats / m.totalCapacity) * 100))
            : 0,
      }))
      .sort((a, b) => b.bookedSeats - a.bookedSeats || b.ratingAvg - a.ratingAvg)
      .slice(0, 6);

    const payload = {
      activeCities: cities.length,
      activeTheatres,
      nowShowingCount,
      upcomingCount,
      showsNext24h,
      confirmedTicketsCount,
      totalRevenuePaise,
      hottestMovies,
      updatedAt: now.toISOString(),
    };

    await this.redis.setJson(cacheKey, payload, 15).catch(() => undefined);
    return payload;
  }
}
