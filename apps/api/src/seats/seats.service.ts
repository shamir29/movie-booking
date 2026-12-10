import { Injectable, NotFoundException } from '@nestjs/common';
import {
  getShowSeatPrice,
  SeatCategory,
  SeatMapItem,
} from '@lumora/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class SeatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async getShowSeatMap(showId: string): Promise<{
    showId: string;
    layoutConfig: unknown;
    seats: SeatMapItem[];
  }> {
    const show = await this.prisma.show.findUnique({
      where: { id: showId },
      include: {
        screen: {
          include: {
            seats: { orderBy: [{ row: 'asc' }, { number: 'asc' }] },
          },
        },
        bookingSeats: {
          select: { seatId: true },
        },
      },
    });

    if (!show) {
      throw new NotFoundException('Show not found');
    }

    const bookedSeatIds = new Set(show.bookingSeats.map((bs) => bs.seatId));
    const seatIds = show.screen.seats.map((s) => s.id);
    const locks = await this.redis
      .getSeatLocksForShow(showId, seatIds)
      .catch(() => ({} as Record<string, string | null>));

    const seats: SeatMapItem[] = show.screen.seats.map((seat) => {
      const category = seat.category as SeatCategory;
      const price = getShowSeatPrice(category, {
        priceRegular: show.priceRegular,
        pricePremium: show.pricePremium,
        priceRecliner: show.priceRecliner,
      });

      if (!seat.isActive) {
        return {
          id: seat.id,
          row: seat.row,
          number: seat.number,
          label: seat.label,
          category,
          price,
          status: 'UNAVAILABLE',
        };
      }

      if (bookedSeatIds.has(seat.id)) {
        return {
          id: seat.id,
          row: seat.row,
          number: seat.number,
          label: seat.label,
          category,
          price,
          status: 'BOOKED',
        };
      }

      const rawLock = locks[seat.id];
      const lockedByUserId = this.redis.extractLockUserId(rawLock ?? null);
      if (lockedByUserId) {
        return {
          id: seat.id,
          row: seat.row,
          number: seat.number,
          label: seat.label,
          category,
          price,
          status: 'LOCKED',
          lockedByUserId,
        };
      }

      return {
        id: seat.id,
        row: seat.row,
        number: seat.number,
        label: seat.label,
        category,
        price,
        status: 'AVAILABLE',
      };
    });

    return {
      showId: show.id,
      layoutConfig: show.screen.layoutConfig,
      seats,
    };
  }
}
