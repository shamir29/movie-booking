import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus } from '@prisma/client';
import { CreateReviewInput } from '@lumora/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiService: AiService,
  ) {}

  findByMovie(movieId: string) {
    return this.prisma.review.findMany({
      where: { movieId },
      include: {
        user: { select: { id: true, name: true, avatarUrl: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createOrUpdate(userId: string, input: CreateReviewInput) {
    const movie = await this.prisma.movie.findUnique({
      where: { id: input.movieId },
    });
    if (!movie) throw new NotFoundException('Movie not found');

    const moderation = await this.aiService.moderateReviewComment(input.comment);
    if (!moderation.allowed) {
      throw new BadRequestException(
        moderation.reason || 'Review violates content guidelines',
      );
    }

    // Verified bookers only
    const verifiedBooking = await this.prisma.booking.findFirst({
      where: {
        userId,
        status: BookingStatus.CONFIRMED,
        show: { movieId: input.movieId },
      },
    });
    if (!verifiedBooking) {
      throw new ForbiddenException(
        'Only users with a confirmed ticket booking can review this movie',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const review = await tx.review.upsert({
        where: {
          userId_movieId: { userId, movieId: input.movieId },
        },
        update: {
          rating: input.rating,
          comment: input.comment,
          isVerifiedBooking: true,
        },
        create: {
          userId,
          movieId: input.movieId,
          rating: input.rating,
          comment: input.comment,
          isVerifiedBooking: true,
        },
        include: {
          user: { select: { id: true, name: true, avatarUrl: true } },
        },
      });

      const stats = await tx.review.aggregate({
        where: { movieId: input.movieId },
        _avg: { rating: true },
        _count: { rating: true },
      });

      await tx.movie.update({
        where: { id: input.movieId },
        data: {
          ratingAvg: Number((stats._avg.rating || 0).toFixed(1)),
          ratingCount: stats._count.rating,
        },
      });

      return review;
    });
  }
}
