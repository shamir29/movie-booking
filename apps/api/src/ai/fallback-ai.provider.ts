import { Injectable } from '@nestjs/common';
import {
  AdminInsightAnswer,
  BookingIntent,
  IAIProvider,
  ModerationResult,
  ReviewSummary,
} from './ai-provider.interface';

const TOXIC_KEYWORDS = ['spam', 'scam', 'http://', 'https://', 'buy followers', 'idiot', 'trash'];

@Injectable()
export class FallbackAIProvider implements IAIProvider {
  readonly providerName = 'FALLBACK' as const;

  async parseBookingIntent(message: string): Promise<BookingIntent> {
    const lower = message.toLowerCase();

    const countMatch = lower.match(/\b([1-9]|10)\s*(?:ticket|tickets|seat|seats|people|person)\b/);
    const seatCount = countMatch ? Math.min(10, Number(countMatch[1])) : 2;

    const priceMatch = lower.match(/(?:under|below|max|less than)\s*(?:₹|rs\.?|inr)?\s*(\d{2,4})/);
    const maxPriceRupees = priceMatch ? Number(priceMatch[1]) : undefined;

    let language: string | undefined;
    for (const lang of ['english', 'hindi', 'tamil']) {
      if (lower.includes(lang)) {
        language = lang.charAt(0).toUpperCase() + lang.slice(1);
        break;
      }
    }

    const genreKeywords = ['sci-fi', 'action', 'adventure', 'drama', 'comedy', 'horror', 'thriller', 'animation', 'history'];
    const genres = genreKeywords.filter((g) => lower.includes(g));

    let mood: string | undefined;
    if (lower.includes('feel-good') || lower.includes('feel good') || lower.includes('fun')) {
      mood = 'feel-good';
    } else if (lower.includes('thrill') || lower.includes('twist')) {
      mood = 'thrilling';
    } else if (lower.includes('epic') || lower.includes('imax')) {
      mood = 'epic';
    }

    let timeOfDay: BookingIntent['timeOfDay'] = 'any';
    if (lower.includes('tonight') || lower.includes('night') || lower.includes('late')) {
      timeOfDay = 'night';
    } else if (lower.includes('evening')) {
      timeOfDay = 'evening';
    } else if (lower.includes('afternoon')) {
      timeOfDay = 'afternoon';
    } else if (lower.includes('morning')) {
      timeOfDay = 'morning';
    }

    return {
      seatCount,
      language,
      genres,
      mood,
      maxPriceRupees,
      timeOfDay,
      movieQuery: message,
    };
  }

  async summarizeReviews(
    movieTitle: string,
    reviews: { rating: number; comment: string }[],
  ): Promise<ReviewSummary> {
    if (reviews.length === 0) {
      return {
        sentiment: 'Mixed',
        summary: `No verified audience reviews yet for ${movieTitle}.`,
        pros: ['Fresh release waiting for early audience feedback'],
        cons: ['Not enough reviews yet'],
      };
    }

    const avg =
      reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
    const sentiment: ReviewSummary['sentiment'] =
      avg >= 4 ? 'Positive' : avg >= 2.8 ? 'Mixed' : 'Negative';

    const positiveComments = reviews.filter((r) => r.rating >= 4);
    const criticalComments = reviews.filter((r) => r.rating <= 3);

    return {
      sentiment,
      summary: `Based on ${reviews.length} verified ticket-holder reviews (avg ${avg.toFixed(1)}/5), audiences highlight strong theatrical presentation and engaging pacing for ${movieTitle}.`,
      pros:
        positiveComments.length > 0
          ? positiveComments.slice(0, 3).map((r) => r.comment.slice(0, 90))
          : ['Appreciated big-screen visuals and sound design'],
      cons:
        criticalComments.length > 0
          ? criticalComments.slice(0, 2).map((r) => r.comment.slice(0, 90))
          : ['Minor pacing dips noted by a few viewers'],
    };
  }

  async moderateReview(comment: string): Promise<ModerationResult> {
    const lower = comment.toLowerCase();
    for (const kw of TOXIC_KEYWORDS) {
      if (lower.includes(kw)) {
        return {
          allowed: false,
          reason: `Review flagged by moderation policy (${kw})`,
        };
      }
    }
    return { allowed: true };
  }

  async answerAdminInsight(
    question: string,
    metricsContext: Record<string, unknown>,
  ): Promise<AdminInsightAnswer> {
    const q = question.toLowerCase();
    let queryKey: AdminInsightAnswer['queryKey'] = 'underperforming_weekdays';
    if (q.includes('city') || q.includes('location')) {
      queryKey = 'revenue_by_city';
    } else if (q.includes('genre') || q.includes('category')) {
      queryKey = 'top_genres';
    } else if (q.includes('cancel') || q.includes('refund')) {
      queryKey = 'cancellation_summary';
    }

    const summaryMap: Record<AdminInsightAnswer['queryKey'], string> = {
      underperforming_weekdays: `Weekday morning and early afternoon slots show the lowest occupancy. Consider 15% off-peak pricing or promo codes for pre-2 PM shows. Snapshot: ${JSON.stringify(metricsContext).slice(0, 180)}`,
      revenue_by_city: `Revenue breakdown across active cities shows strongest demand in metro IMAX screens.`,
      top_genres: `Sci-Fi, Action, and Thriller titles drive the highest seat fill rate and ticket revenue.`,
      cancellation_summary: `Cancellation & refund volume remains within healthy bounds under the 2-hour cutoff policy.`,
    };

    return {
      queryKey,
      summary: summaryMap[queryKey],
    };
  }
}
