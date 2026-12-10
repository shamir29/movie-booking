import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import {
  aiAdminQuerySchema,
  aiAssistantRequestSchema,
  aiFeedbackSchema,
  bestSeatsQuerySchema,
  idParamSchema,
  searchQuerySchema,
  UserRole,
} from '@lumora/shared';
import { UserRole as PrismaUserRole } from '@prisma/client';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AiService } from './ai.service';

@ApiTags('ai')
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('assistant')
  assistant(
    @Body(new ZodValidationPipe(aiAssistantRequestSchema))
    body: { message: string; city?: string },
    @CurrentUser() user?: AuthUser,
  ) {
    return this.aiService.runBookingAssistant(
      body.message,
      body.city || 'Mumbai',
      user?.id,
    );
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('assistant/stream')
  async assistantStream(
    @Body(new ZodValidationPipe(aiAssistantRequestSchema))
    body: { message: string; city?: string },
    @CurrentUser() user: AuthUser | undefined,
    @Res() res: Response,
  ) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const result = await this.aiService.runBookingAssistant(
      body.message,
      body.city || 'Mumbai',
      user?.id,
    );

    const words = result.reply.split(' ');
    for (let i = 0; i < words.length; i += 3) {
      const chunk = words.slice(i, i + 3).join(' ') + ' ';
      res.write(`event: delta\ndata: ${JSON.stringify({ text: chunk })}\n\n`);
    }
    res.write(`event: done\ndata: ${JSON.stringify(result)}\n\n`);
    res.end();
  }

  @Public()
  @Get('search')
  semanticSearch(
    @Query(new ZodValidationPipe(searchQuerySchema)) query: { q: string },
  ) {
    return this.aiService.semanticSearch(query.q);
  }

  @Public()
  @Get('recommendations')
  recommendations(@CurrentUser() user?: AuthUser) {
    return this.aiService.getRecommendations(user?.id);
  }

  @Public()
  @Get('shows/:showId/best-seats')
  bestSeats(
    @Param('showId', new ZodValidationPipe(idParamSchema)) showId: string,
    @Query(new ZodValidationPipe(bestSeatsQuerySchema))
    query: { count: number },
    @CurrentUser() user?: AuthUser,
  ) {
    return this.aiService.suggestBestSeatsForShow(
      showId,
      query.count,
      user?.id,
    );
  }

  @Public()
  @Get('movies/:movieId/review-summary')
  reviewSummary(
    @Param('movieId', new ZodValidationPipe(idParamSchema)) movieId: string,
  ) {
    return this.aiService.getReviewSummary(movieId);
  }

  @Roles(UserRole.THEATRE_ADMIN, UserRole.SUPER_ADMIN)
  @Get('shows/:showId/pricing-suggestion')
  pricingSuggestion(
    @Param('showId', new ZodValidationPipe(idParamSchema)) showId: string,
  ) {
    return this.aiService.getDynamicPricingSuggestion(showId);
  }

  @Roles(UserRole.THEATRE_ADMIN, UserRole.SUPER_ADMIN)
  @Post('shows/:showId/apply-pricing')
  applyPricing(
    @Param('showId', new ZodValidationPipe(idParamSchema)) showId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.aiService.applyDynamicPricing(
      showId,
      user.id,
      user.role as unknown as PrismaUserRole,
    );
  }

  @Roles(UserRole.SUPER_ADMIN)
  @Post('admin/insights')
  adminInsights(
    @Body(new ZodValidationPipe(aiAdminQuerySchema))
    body: { question: string },
    @CurrentUser() user: AuthUser,
  ) {
    return this.aiService.getAdminInsights(body.question, user.id);
  }

  @Roles(UserRole.SUPER_ADMIN)
  @Get('admin/anomalies')
  adminAnomalies() {
    return this.aiService.getAdminAnomaliesAndForecast();
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('feedback')
  feedback(
    @Body(new ZodValidationPipe(aiFeedbackSchema))
    body: { traceId: string; rating: 1 | -1 },
  ) {
    return this.aiService.recordFeedback(body.traceId, body.rating);
  }
}
