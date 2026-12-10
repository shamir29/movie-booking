import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  idParamSchema,
  movieListQuerySchema,
} from '@lumora/shared';
import { MovieStatus } from '@prisma/client';
import { Public } from '../common/decorators/public.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { MoviesService } from './movies.service';

@ApiTags('movies')
@Controller('movies')
export class MoviesController {
  constructor(private readonly moviesService: MoviesService) {}

  @Public()
  @Get()
  findAll(
    @Query(new ZodValidationPipe(movieListQuerySchema))
    query: {
      status?: MovieStatus;
      genre?: string;
      language?: string;
      format?: string;
      minRating?: number;
      search?: string;
    },
  ) {
    return this.moviesService.findAll({
      status: query.status,
      genre: query.genre,
      language: query.language,
      format: query.format,
      minRating: query.minRating,
      search: query.search,
    });
  }

  @Public()
  @Get('meta/genres')
  getGenres() {
    return this.moviesService.getGenres();
  }

  @Public()
  @Get('meta/cities')
  getCities() {
    return this.moviesService.getCities();
  }

  @Public()
  @Get('meta/live-pulse')
  getLivePulse() {
    return this.moviesService.getLivePulse();
  }

  @Public()
  @Get(':idOrSlug')
  findOne(@Param('idOrSlug', new ZodValidationPipe(idParamSchema)) idOrSlug: string) {
    return this.moviesService.findOne(idOrSlug);
  }
}