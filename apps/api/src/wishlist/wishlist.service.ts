import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class WishlistService {
  constructor(private readonly prisma: PrismaService) {}

  findForUser(userId: string) {
    return this.prisma.wishlist.findMany({
      where: { userId },
      include: {
        movie: { include: { genres: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async toggle(userId: string, movieId: string, notifyOnRelease = true) {
    const movie = await this.prisma.movie.findUnique({ where: { id: movieId } });
    if (!movie) throw new NotFoundException('Movie not found');

    const existing = await this.prisma.wishlist.findUnique({
      where: { userId_movieId: { userId, movieId } },
    });

    if (existing) {
      await this.prisma.wishlist.delete({ where: { id: existing.id } });
      return { wishlisted: false, movieId };
    }

    await this.prisma.wishlist.create({
      data: { userId, movieId, notifyOnRelease },
    });
    return { wishlisted: true, movieId };
  }
}
