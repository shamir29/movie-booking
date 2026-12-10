import { Injectable } from '@nestjs/common';
import { BookingStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const [
      totalUsers,
      totalTheatres,
      totalMovies,
      confirmedBookings,
      cancelledBookings,
      recentBookings,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.theatre.count({ where: { isApproved: true } }),
      this.prisma.movie.count(),
      this.prisma.booking.findMany({
        where: { status: BookingStatus.CONFIRMED },
        select: {
          totalAmount: true,
          confirmedAt: true,
          createdAt: true,
          seatIds: true,
          show: {
            select: {
              movieId: true,
              movie: { select: { id: true, title: true, posterUrl: true } },
            },
          },
        },
      }),
      this.prisma.booking.count({ where: { status: BookingStatus.CANCELLED } }),
      this.prisma.booking.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { name: true, email: true } },
          show: { include: { movie: { select: { title: true } } } },
        },
      }),
    ]);

    const totalRevenuePaise = confirmedBookings.reduce(
      (sum, b) => sum + b.totalAmount,
      0,
    );
    const totalTicketsSold = confirmedBookings.reduce(
      (sum, b) => sum + b.seatIds.length,
      0,
    );

    // Top movies aggregation
    const movieRevenueMap = new Map<
      string,
      { movieId: string; title: string; posterUrl: string; revenuePaise: number; bookings: number; tickets: number }
    >();

    // Daily revenue series (last 7 days)
    const dailyMap = new Map<string, { date: string; revenuePaise: number; bookings: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { date: key, revenuePaise: 0, bookings: 0 });
    }

    for (const b of confirmedBookings) {
      const m = b.show.movie;
      const existing = movieRevenueMap.get(m.id) || {
        movieId: m.id,
        title: m.title,
        posterUrl: m.posterUrl,
        revenuePaise: 0,
        bookings: 0,
        tickets: 0,
      };
      existing.revenuePaise += b.totalAmount;
      existing.bookings += 1;
      existing.tickets += b.seatIds.length;
      movieRevenueMap.set(m.id, existing);

      const dateKey = (b.confirmedAt || b.createdAt).toISOString().slice(0, 10);
      const dayEntry = dailyMap.get(dateKey);
      if (dayEntry) {
        dayEntry.revenuePaise += b.totalAmount;
        dayEntry.bookings += 1;
      }
    }

    const topMovies = Array.from(movieRevenueMap.values())
      .sort((a, b) => b.revenuePaise - a.revenuePaise)
      .slice(0, 5);

    return {
      kpis: {
        totalRevenuePaise,
        confirmedBookingsCount: confirmedBookings.length,
        cancelledBookingsCount: cancelledBookings,
        totalTicketsSold,
        totalUsers,
        totalTheatres,
        totalMovies,
      },
      topMovies,
      dailyRevenue: Array.from(dailyMap.values()),
      recentBookings,
    };
  }
}
