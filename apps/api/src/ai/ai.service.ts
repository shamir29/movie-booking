import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus, MovieStatus, UserRole } from '@prisma/client';
import { SeatCategory, UserRole as SharedUserRole } from '@lumora/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { SeatsService } from '../seats/seats.service';
import { ClaudeAIProvider } from './claude-ai.provider';
import { FallbackAIProvider } from './fallback-ai.provider';
import {
  computeTextEmbedding,
  cosineSimilarity,
  levenshtein,
  pickBestSeats,
  sanitizePromptInput,
} from './ai-utils';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly seatsService: SeatsService,
    private readonly claudeProvider: ClaudeAIProvider,
    private readonly fallbackProvider: FallbackAIProvider,
  ) {}

  private get provider() {
    return process.env.ANTHROPIC_API_KEY
      ? this.claudeProvider
      : this.fallbackProvider;
  }

  private async logInteraction(
    feature: string,
    startedAt: number,
    userId?: string,
  ): Promise<string> {
    const latencyMs = Date.now() - startedAt;
    const providerName = this.provider.providerName;
    this.logger.log(
      `[AI] feature=${feature} provider=${providerName} latencyMs=${latencyMs}`,
    );
    const record = await this.prisma.aiInteractionLog
      .create({
        data: {
          userId: userId || null,
          feature,
          provider: providerName,
          latencyMs,
        },
      })
      .catch(() => null);
    return record?.id || `${feature}-${Date.now()}`;
  }

  async recordFeedback(traceId: string, rating: 1 | -1) {
    await this.prisma.aiInteractionLog
      .updateMany({
        where: { id: traceId },
        data: { feedback: rating },
      })
      .catch(() => undefined);
    return { recorded: true, traceId, rating };
  }

  // 1. AI Booking Assistant with whitelisted tool calls
  async runBookingAssistant(
    rawMessage: string,
    city = 'Mumbai',
    userId?: string,
  ) {
    const startedAt = Date.now();
    const message = sanitizePromptInput(rawMessage, 500);
    const intent = await this.provider.parseBookingIntent(message);

    // Tool 1: search_movies (semantic + filter)
    const searchHits = await this.semanticSearch(message, {
      language: intent.language,
      genres: intent.genres,
    });

    const topMovie = searchHits[0];
    if (!topMovie) {
      const traceId = await this.logInteraction('assistant', startedAt, userId);
      return {
        traceId,
        reply: `I couldn't find a matching movie right now. Try broadening your language or genre filter!`,
        recommendations: [],
        handoff: null,
      };
    }

    // Tool 2: get_showtimes in city
    const now = new Date();
    const maxPricePaise = intent.maxPriceRupees
      ? intent.maxPriceRupees * 100
      : undefined;

    const shows = await this.prisma.show.findMany({
      where: {
        movieId: topMovie.id,
        isActive: true,
        startTime: { gt: now },
        ...(maxPricePaise ? { priceRegular: { lte: maxPricePaise } } : {}),
        screen: {
          theatre: {
            isApproved: true,
            isActive: true,
            city: { equals: city, mode: 'insensitive' },
          },
        },
      },
      include: {
        screen: { include: { theatre: true } },
      },
      orderBy: { startTime: 'asc' },
      take: 12,
    });

    // Filter by requested timeOfDay
    const matchingShow =
      shows.find((s) => {
        const hr = new Date(s.startTime).getHours();
        if (intent.timeOfDay === 'morning') return hr < 12;
        if (intent.timeOfDay === 'afternoon') return hr >= 12 && hr < 16;
        if (intent.timeOfDay === 'evening') return hr >= 16 && hr < 20;
        if (intent.timeOfDay === 'night') return hr >= 19;
        return true;
      }) || shows[0];

    if (!matchingShow) {
      const traceId = await this.logInteraction('assistant', startedAt, userId);
      return {
        traceId,
        reply: `I recommend **${topMovie.title}** (${topMovie.language}), though no upcoming shows in ${city} matched that price/time window.`,
        recommendations: searchHits.slice(0, 3),
        handoff: {
          movieSlug: topMovie.slug,
          movieTitle: topMovie.title,
        },
      };
    }

    // Tool 3 & 4: get_seat_availability + suggest_seats
    const seatMap = await this.seatsService.getShowSeatMap(matchingShow.id);
    const suggestion = pickBestSeats(
      seatMap.seats,
      intent.seatCount,
      maxPricePaise,
    );

    // Tool 5: apply_coupon (suggest best active coupon if subtotal qualifies)
    const subtotalPaise = suggestion.seats.reduce((sum, s) => sum + s.price, 0);
    const activeCoupons = await this.prisma.coupon.findMany({
      where: {
        isActive: true,
        validFrom: { lte: now },
        validUntil: { gte: now },
        minOrderAmount: { lte: subtotalPaise },
      },
      orderBy: { discountValue: 'desc' },
      take: 1,
    });
    const bestCoupon = activeCoupons[0] || null;

    const traceId = await this.logInteraction('assistant', startedAt, userId);

    const showTimeFormatted = new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(matchingShow.startTime);

    const reply =
      suggestion.seats.length > 0
        ? `Found **${topMovie.title}** (${topMovie.language} • ${matchingShow.format}) at **${matchingShow.screen.theatre.name}, ${city}** on ${showTimeFormatted}. Suggested ${suggestion.seats.length} seat(s): **${suggestion.seats.map((s) => s.label).join(', ')}**${bestCoupon ? ` (eligible for promo \`${bestCoupon.code}\`)` : ''}. Confirm below to lock seats and proceed to checkout.`
        : `Found **${topMovie.title}** at **${matchingShow.screen.theatre.name}**, though not enough seats fit under your price cap. Click below to inspect the live seat map.`;

    return {
      traceId,
      reply,
      intent,
      recommendations: searchHits.slice(0, 3).map((m) => ({
        id: m.id,
        title: m.title,
        slug: m.slug,
        posterUrl: m.posterUrl,
        language: m.language,
      })),
      handoff: {
        movieSlug: topMovie.slug,
        movieTitle: topMovie.title,
        showId: matchingShow.id,
        theatreName: matchingShow.screen.theatre.name,
        startTime: matchingShow.startTime,
        seatIds: suggestion.seats.map((s) => s.id),
        seatLabels: suggestion.seats.map((s) => s.label),
        subtotalPaise,
        suggestedCoupon: bestCoupon?.code || null,
      },
    };
  }

  // 2. Semantic + Typo-Tolerant Natural Language Search
  async semanticSearch(
    rawQuery: string,
    filters?: { language?: string; genres?: string[] },
  ) {
    const query = sanitizePromptInput(rawQuery, 200);
    const cacheKey = `ai:search:${query.toLowerCase()}:${filters?.language || ''}`;
    const cached = await this.redis
      .getJson<{ id: string; title: string; slug: string; posterUrl: string; language: string; score: number }[]>(cacheKey)
      .catch(() => null);
    if (cached) return cached;

    const movies = await this.prisma.movie.findMany({
      where: {
        status: { not: MovieStatus.ARCHIVED },
        ...(filters?.language
          ? { language: { equals: filters.language, mode: 'insensitive' } }
          : {}),
      },
      include: { genres: true },
    });

    const queryVec = computeTextEmbedding(query);
    const qTokens = query.toLowerCase().split(/\s+/).filter(Boolean);

    const scored = movies.map((m) => {
      const movieText = `${m.title} ${m.synopsis} ${m.language} ${m.genres.map((g) => g.name).join(' ')}`;
      const movieVec = m.embedding.length
        ? m.embedding
        : computeTextEmbedding(movieText);

      let score = cosineSimilarity(queryVec, movieVec);

      // Typo-tolerant title bonus via Levenshtein
      const titleWords = m.title.toLowerCase().split(/\s+/);
      for (const qt of qTokens) {
        if (m.title.toLowerCase().includes(qt)) score += 0.35;
        for (const tw of titleWords) {
          if (qt.length >= 4 && levenshtein(qt, tw) <= 2) {
            score += 0.3;
          }
        }
      }
      if (filters?.genres?.length) {
        const gSlugs = m.genres.map((g) => g.name.toLowerCase());
        if (filters.genres.some((fg) => gSlugs.includes(fg.toLowerCase()))) {
          score += 0.25;
        }
      }

      return { ...m, score: Number(score.toFixed(4)) };
    });

    const sorted = scored.sort((a, b) => b.score - a.score).slice(0, 8);
    await this.redis.setJson(cacheKey, sorted, 120).catch(() => undefined);
    return sorted;
  }

  // 3. Personalized Recommendations ("Because you watched X" + cold start fallback)
  async getRecommendations(userId?: string) {
    const startedAt = Date.now();
    const movies = await this.prisma.movie.findMany({
      where: { status: { not: MovieStatus.ARCHIVED } },
      include: { genres: true },
      orderBy: [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }],
    });

    if (!userId) {
      const traceId = await this.logInteraction('recommendations', startedAt);
      return {
        traceId,
        reason: 'Trending across CineVerse theatres',
        movies: movies.slice(0, 4),
      };
    }

    const [bookings, wishlists] = await Promise.all([
      this.prisma.booking.findMany({
        where: { userId, status: BookingStatus.CONFIRMED },
        include: { show: { include: { movie: { include: { genres: true } } } } },
        take: 5,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.wishlist.findMany({
        where: { userId },
        include: { movie: { include: { genres: true } } },
        take: 5,
      }),
    ]);

    const seedMovies = [
      ...bookings.map((b) => b.show.movie),
      ...wishlists.map((w) => w.movie),
    ];

    if (seedMovies.length === 0) {
      const traceId = await this.logInteraction('recommendations', startedAt, userId);
      return {
        traceId,
        reason: 'Top rated & trending in your city',
        movies: movies.slice(0, 4),
      };
    }

    const seedIds = new Set(seedMovies.map((m) => m.id));
    const anchor = seedMovies[0];
    const anchorVec = anchor.embedding.length
      ? anchor.embedding
      : computeTextEmbedding(
          `${anchor.title} ${anchor.synopsis} ${anchor.genres.map((g) => g.name).join(' ')}`,
        );

    const ranked = movies
      .filter((m) => !seedIds.has(m.id))
      .map((m) => {
        const vec = m.embedding.length
          ? m.embedding
          : computeTextEmbedding(
              `${m.title} ${m.synopsis} ${m.genres.map((g) => g.name).join(' ')}`,
            );
        return {
          ...m,
          score: cosineSimilarity(anchorVec, vec) + m.ratingAvg * 0.05,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    const traceId = await this.logInteraction('recommendations', startedAt, userId);
    return {
      traceId,
      reason: `Because you liked ${anchor.title}`,
      movies: ranked.length > 0 ? ranked : movies.slice(0, 4),
    };
  }

  // 4. Smart Seat Selection
  async suggestBestSeatsForShow(showId: string, count = 2, userId?: string) {
    const startedAt = Date.now();
    const safeCount = Math.min(10, Math.max(1, Number(count) || 2));
    const seatMap = await this.seatsService.getShowSeatMap(showId);
    const result = pickBestSeats(seatMap.seats, safeCount);
    const traceId = await this.logInteraction('smart_seats', startedAt, userId);
    return { traceId, ...result };
  }

  // 5. Review Intelligence (cached) + Moderation
  async getReviewSummary(movieId: string) {
    const startedAt = Date.now();
    const cacheKey = `ai:review-summary:${movieId}`;
    const cached = await this.redis
      .getJson<Record<string, unknown>>(cacheKey)
      .catch(() => null);
    if (cached) return cached;

    const movie = await this.prisma.movie.findUnique({
      where: { id: movieId },
      include: {
        reviews: {
          select: { rating: true, comment: true },
          take: 30,
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!movie) throw new NotFoundException('Movie not found');

    const summary = await this.provider.summarizeReviews(
      movie.title,
      movie.reviews,
    );
    const traceId = await this.logInteraction('review_summary', startedAt);
    const payload = { traceId, ...summary };
    await this.redis.setJson(cacheKey, payload, 180).catch(() => undefined);
    return payload;
  }

  moderateReviewComment(comment: string) {
    return this.provider.moderateReview(sanitizePromptInput(comment, 1000));
  }

  // 6. Dynamic Pricing Engine (Admin-approved, capped)
  async getDynamicPricingSuggestion(showId: string) {
    const startedAt = Date.now();
    const show = await this.prisma.show.findUnique({
      where: { id: showId },
      include: {
        screen: true,
        _count: { select: { bookingSeats: true } },
      },
    });
    if (!show) throw new NotFoundException('Show not found');

    const occupancy =
      show.screen.totalSeats > 0
        ? show._count.bookingSeats / show.screen.totalSeats
        : 0;
    const hoursUntilShow =
      (show.startTime.getTime() - Date.now()) / (1000 * 60 * 60);
    const day = show.startTime.getDay();
    const hour = show.startTime.getHours();
    const isWeekend = day === 0 || day === 5 || day === 6;
    const isPrimeEvening = hour >= 18 && hour <= 22;

    let multiplier = 1.0;
    const reasons: string[] = [];

    if (occupancy >= 0.7) {
      multiplier += 0.2;
      reasons.push(`High occupancy (${Math.round(occupancy * 100)}%)`);
    } else if (occupancy < 0.2 && hoursUntilShow > 0 && hoursUntilShow < 12) {
      multiplier -= 0.15;
      reasons.push(`Low fill rate (${Math.round(occupancy * 100)}%) within 12h`);
    }
    if (isWeekend) {
      multiplier += 0.1;
      reasons.push('Weekend demand boost');
    }
    if (isPrimeEvening) {
      multiplier += 0.08;
      reasons.push('Prime evening slot');
    }

    // Strict safety cap [0.80, 1.40]
    multiplier = Math.min(1.4, Math.max(0.8, Number(multiplier.toFixed(2))));

    const roundTo10Rupees = (paise: number) =>
      Math.round((paise * multiplier) / 1000) * 1000;

    const traceId = await this.logInteraction('dynamic_pricing', startedAt);
    return {
      traceId,
      showId,
      current: {
        priceRegular: show.priceRegular,
        pricePremium: show.pricePremium,
        priceRecliner: show.priceRecliner,
      },
      suggested: {
        priceRegular: roundTo10Rupees(show.priceRegular),
        pricePremium: roundTo10Rupees(show.pricePremium),
        priceRecliner: roundTo10Rupees(show.priceRecliner),
      },
      multiplier,
      occupancyPct: Math.round(occupancy * 100),
      rationale: reasons.length
        ? reasons.join(' • ')
        : 'Baseline demand — current pricing is optimal.',
    };
  }

  async applyDynamicPricing(showId: string, actorId: string, role: UserRole) {
    const show = await this.prisma.show.findUnique({
      where: { id: showId },
      include: { screen: { include: { theatre: true } } },
    });
    if (!show) throw new NotFoundException('Show not found');
    if (
      role !== UserRole.SUPER_ADMIN &&
      show.screen.theatre.ownerId !== actorId
    ) {
      throw new ForbiddenException('You do not own this show');
    }

    const suggestion = await this.getDynamicPricingSuggestion(showId);
    const updated = await this.prisma.show.update({
      where: { id: showId },
      data: suggestion.suggested,
    });
    return { updated, suggestion };
  }

  // 7. Admin AI Insights, Demand Forecast & Anomaly Detection
  async getAdminInsights(rawQuestion: string, userId?: string) {
    const startedAt = Date.now();
    const question = sanitizePromptInput(rawQuestion, 400);

    const [shows, bookingsByCity, cancelledCount] = await Promise.all([
      this.prisma.show.findMany({
        take: 100,
        include: {
          screen: { include: { theatre: true } },
          _count: { select: { bookingSeats: true } },
        },
        orderBy: { startTime: 'desc' },
      }),
      this.prisma.booking.findMany({
        where: { status: BookingStatus.CONFIRMED },
        select: {
          totalAmount: true,
          show: {
            select: {
              screen: { select: { theatre: { select: { city: true } } } },
            },
          },
        },
      }),
      this.prisma.booking.count({ where: { status: BookingStatus.CANCELLED } }),
    ]);

    const weekdaySlots = new Map<string, { label: string; avgOccupancy: number; count: number; totalOcc: number }>();
    for (const s of shows) {
      const d = s.startTime.getDay();
      if (d >= 1 && d <= 4) {
        const hr = s.startTime.getHours();
        const bucket = hr < 12 ? 'Morning (<12PM)' : hr < 16 ? 'Afternoon (12-4PM)' : hr < 20 ? 'Evening (4-8PM)' : 'Night (8PM+)';
        const occ = s.screen.totalSeats > 0 ? (s._count.bookingSeats / s.screen.totalSeats) * 100 : 0;
        const curr = weekdaySlots.get(bucket) || { label: bucket, avgOccupancy: 0, count: 0, totalOcc: 0 };
        curr.count += 1;
        curr.totalOcc += occ;
        curr.avgOccupancy = Math.round(curr.totalOcc / curr.count);
        weekdaySlots.set(bucket, curr);
      }
    }

    const cityRevenue = new Map<string, number>();
    for (const b of bookingsByCity) {
      const city = b.show.screen.theatre.city;
      cityRevenue.set(city, (cityRevenue.get(city) || 0) + b.totalAmount);
    }

    const metricsContext = {
      weekdaySlots: Array.from(weekdaySlots.values()),
      cityRevenuePaise: Object.fromEntries(cityRevenue),
      cancelledCount,
    };

    const answer = await this.provider.answerAdminInsight(
      question,
      metricsContext,
    );
    const traceId = await this.logInteraction('admin_insights', startedAt, userId);

    const chartData =
      answer.queryKey === 'revenue_by_city'
        ? Array.from(cityRevenue.entries()).map(([label, value]) => ({
            label,
            value: Math.round(value / 100),
          }))
        : Array.from(weekdaySlots.values()).map((w) => ({
            label: w.label,
            value: w.avgOccupancy,
          }));

    return {
      traceId,
      queryKey: answer.queryKey,
      summary: answer.summary,
      chartData,
    };
  }

  async getAdminAnomaliesAndForecast() {
    const startedAt = Date.now();
    const [upcomingShows, recentBookings] = await Promise.all([
      this.prisma.show.findMany({
        where: { startTime: { gt: new Date() }, isActive: true },
        include: {
          movie: { select: { title: true } },
          screen: { include: { theatre: { select: { name: true } } } },
          _count: { select: { bookingSeats: true } },
        },
        orderBy: { startTime: 'asc' },
        take: 8,
      }),
      this.prisma.booking.findMany({
        where: {
          createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
          status: { in: [BookingStatus.EXPIRED, BookingStatus.CANCELLED] },
        },
        include: { user: { select: { id: true, email: true, name: true } } },
      }),
    ]);

    const forecasts = upcomingShows.map((s) => {
      const currentOcc =
        s.screen.totalSeats > 0
          ? (s._count.bookingSeats / s.screen.totalSeats) * 100
          : 0;
      const day = s.startTime.getDay();
      const weekendBoost = day === 0 || day === 5 || day === 6 ? 25 : 12;
      const predictedOccupancyPct = Math.min(
        98,
        Math.round(currentOcc + weekendBoost),
      );
      return {
        showId: s.id,
        movieTitle: s.movie.title,
        theatreName: s.screen.theatre.name,
        startTime: s.startTime,
        currentOccupancyPct: Math.round(currentOcc),
        predictedOccupancyPct,
      };
    });

    const userAbuseCount = new Map<
      string,
      { userId: string; email: string; name: string; count: number }
    >();
    for (const b of recentBookings) {
      const curr = userAbuseCount.get(b.userId) || {
        userId: b.userId,
        email: b.user.email,
        name: b.user.name,
        count: 0,
      };
      curr.count += 1;
      userAbuseCount.set(b.userId, curr);
    }

    const anomalies = Array.from(userAbuseCount.values())
      .filter((u) => u.count >= 4)
      .map((u) => ({
        ...u,
        severity: u.count >= 8 ? 'HIGH' : 'MEDIUM',
        reason: `${u.count} expired/cancelled seat holds in last 24h`,
      }));

    const traceId = await this.logInteraction('admin_anomalies', startedAt);
    return { traceId, forecasts, anomalies };
  }
}
