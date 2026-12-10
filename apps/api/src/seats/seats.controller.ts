import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { idParamSchema } from '@lumora/shared';
import { Public } from '../common/decorators/public.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { SeatsService } from './seats.service';

@ApiTags('seats')
@Controller('seats')
export class SeatsController {
  constructor(private readonly seatsService: SeatsService) {}

  @Public()
  @Get('show/:showId')
  getShowSeatMap(
    @Param('showId', new ZodValidationPipe(idParamSchema)) showId: string,
  ) {
    return this.seatsService.getShowSeatMap(showId);
  }
}