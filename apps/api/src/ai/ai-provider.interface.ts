import { z } from 'zod';

export const bookingIntentSchema = z.object({
  seatCount: z.number().int().min(1).max(10).default(2),
  language: z.string().optional(),
  genres: z.array(z.string()).default([]),
  mood: z.string().optional(),
  maxPriceRupees: z.number().int().positive().optional(),
  timeOfDay: z.enum(['morning', 'afternoon', 'evening', 'night', 'any']).default('any'),
  movieQuery: z.string().optional(),
});

export type BookingIntent = z.infer<typeof bookingIntentSchema>;

export const reviewSummarySchema = z.object({
  sentiment: z.enum(['Positive', 'Mixed', 'Negative']),
  summary: z.string(),
  pros: z.array(z.string()).max(4),
  cons: z.array(z.string()).max(4),
});

export type ReviewSummary = z.infer<typeof reviewSummarySchema>;

export const moderationResultSchema = z.object({
  allowed: z.boolean(),
  reason: z.string().optional(),
});

export type ModerationResult = z.infer<typeof moderationResultSchema>;

export const adminInsightAnswerSchema = z.object({
  queryKey: z.enum([
    'underperforming_weekdays',
    'revenue_by_city',
    'top_genres',
    'cancellation_summary',
  ]),
  summary: z.string(),
});

export type AdminInsightAnswer = z.infer<typeof adminInsightAnswerSchema>;

export interface IAIProvider {
  readonly providerName: 'CLAUDE' | 'FALLBACK';
  parseBookingIntent(message: string): Promise<BookingIntent>;
  summarizeReviews(
    movieTitle: string,
    reviews: { rating: number; comment: string }[],
  ): Promise<ReviewSummary>;
  moderateReview(comment: string): Promise<ModerationResult>;
  answerAdminInsight(
    question: string,
    metricsContext: Record<string, unknown>,
  ): Promise<AdminInsightAnswer>;
}
