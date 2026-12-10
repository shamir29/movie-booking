import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CreateScreenInput,
  createScreenSchema,
  idParamSchema,
  UserRole,
} from '@lumora/shared';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ScreensService } from './screens.service';

@ApiTags('screens')
@Controller('screens')
export class ScreensController {
  constructor(private readonly screensService: ScreensService) {}

  @Roles(UserRole.THEATRE_ADMIN, UserRole.SUPER_ADMIN)
  @Get('theatre/:theatreId')
  findByTheatre(
    @Param('theatreId', new ZodValidationPipe(idParamSchema)) theatreId: string,
  ) {
    return this.screensService.findByTheatre(theatreId);
  }

  @Roles(UserRole.THEATRE_ADMIN, UserRole.SUPER_ADMIN)
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createScreenSchema)) body: CreateScreenInput,
  ) {
    return this.screensService.create(user.id, user.role, body);
  }

  @Roles(UserRole.THEATRE_ADMIN, UserRole.SUPER_ADMIN)
  @Put(':id/layout')
  updateLayout(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createScreenSchema.shape.seats))
    seats: CreateScreenInput['seats'],
  ) {
    return this.screensService.updateLayout(id, user.id, user.role, seats);
  }
}
