import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import {
  AdminInsightAnswer,
  adminInsightAnswerSchema,
  BookingIntent,
  bookingIntentSchema,
  IAIProvider,
  ModerationResult,
  moderationResultSchema,
  ReviewSummary,
  reviewSummarySchema,
} from './ai-provider.interface';
import { FallbackAIProvider } from './fallback-ai.provider';
import { sanitizePromptInput } from './ai-utils';
import {
  SimpleCircuitBreaker,
  withRetryAndTimeout,
} from '../common/utils/resilient-call';

@Injectable()
export class ClaudeAIProvider implements IAIProvider {
  readonly providerName = 'CLAUDE' as const;
  private readonly logger = new Logger(ClaudeAIProvider.name);
  private readonly apiKey: string | undefined;
  private readonly circuitBreaker = new SimpleCircuitBreaker(3, 60_000);

  constructor(
    private readonly configService: ConfigService,
    private readonly fallback: FallbackAIProvider,
  ) {
    this.apiKey = this.configService.get<string>('ANTHROPIC_API_KEY') || undefined;
  }

  private async callStructuredJson<T>(
    systemPrompt: string,
    userPrompt: string,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  ): Promise<T | null> {
    if (!this.apiKey || this.circuitBreaker.isOpen()) return null;
    try {
      const res = await withRetryAndTimeout(
        (signal) =>
          fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-api-key': this.apiKey!,
              'anthropic-version': '2023-06-01',
            },
            body: JSON.stringify({
              model: 'claude-3-5-haiku-latest',
              max_tokens: 400,
              system: `${systemPrompt} Respond ONLY with valid raw JSON matching the requested schema. Never include markdown fences.`,
              messages: [
                { role: 'user', content: sanitizePromptInput(userPrompt) },
              ],
            }),
            signal,
          }),
        {
          timeoutMs: 8000,
          retries: 1,
          label: 'Claude API structured call',
          logger: this.logger,
        },
      );

      if (!res.ok) {
        this.circuitBreaker.recordFailure();
        return null;
      }
      const body = (await res.json()) as {
        content?: { type: string; text?: string }[];
      };
      const text = body.content?.[0]?.text || '';
      const parsed = schema.safeParse(JSON.parse(text));
      if (!parsed.success) {
        this.circuitBreaker.recordFailure();
        return null;
      }
      this.circuitBreaker.recordSuccess();
      return parsed.data;
    } catch (err) {
      this.circuitBreaker.recordFailure();
      this.logger.warn(
        `Claude API fallback triggered (circuit failures handled): ${(err as Error).message}`,
      );
      return null;
    }
  }

  async parseBookingIntent(message: string): Promise<BookingIntent> {
    const res = await this.callStructuredJson(
      'Extract movie booking intent JSON: { seatCount (1-10), language?, genres[], mood?, maxPriceRupees?, timeOfDay ("morning"|"afternoon"|"evening"|"night"|"any"), movieQuery? }.',
      message,
      bookingIntentSchema,
    );
    return res ?? this.fallback.parseBookingIntent(message);
  }

  async summarizeReviews(
    movieTitle: string,
    reviews: { rating: number; comment: string }[],
  ): Promise<ReviewSummary> {
    if (reviews.length === 0) {
      return this.fallback.summarizeReviews(movieTitle, reviews);
    }
    const res = await this.callStructuredJson(
      'Summarize movie reviews into JSON: { sentiment ("Positive"|"Mixed"|"Negative"), summary, pros[], cons[] }.',
      `Movie: ${movieTitle}\nReviews:\n${reviews.map((r) => `${r.rating}/5: ${r.comment}`).join('\n')}`,
      reviewSummarySchema,
    );
    return res ?? this.fallback.summarizeReviews(movieTitle, reviews);
  }

  async moderateReview(comment: string): Promise<ModerationResult> {
    const res = await this.callStructuredJson(
      'Check if a movie review contains spam, phishing URLs, or severe toxicity. Return JSON: { allowed: boolean, reason?: string }.',
      comment,
      moderationResultSchema,
    );
    return res ?? this.fallback.moderateReview(comment);
  }

  async answerAdminInsight(
    question: string,
    metricsContext: Record<string, unknown>,
  ): Promise<AdminInsightAnswer> {
    const res = await this.callStructuredJson(
      'Map admin analytics question to one queryKey ("underperforming_weekdays"|"revenue_by_city"|"top_genres"|"cancellation_summary") and write a concise plain-English summary based strictly on the provided metricsContext JSON.',
      `Question: ${question}\nMetrics: ${JSON.stringify(metricsContext)}`,
      adminInsightAnswerSchema,
    );
    return res ?? this.fallback.answerAdminInsight(question, metricsContext);
  }
}
