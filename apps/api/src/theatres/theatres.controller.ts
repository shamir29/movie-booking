import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  cityFilterQuerySchema,
  CreateTheatreInput,
  createTheatreSchema,
  idParamSchema,
  UserRole,
} from '@lumora/shared';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { TheatresService } from './theatres.service';

@ApiTags('theatres')
@Controller('theatres')
export class TheatresController {
  constructor(private readonly theatresService: TheatresService) {}

  @Public()
  @Get()
  findPublic(
    @Query(new ZodValidationPipe(cityFilterQuerySchema))
    query: { city?: string },
  ) {
    return this.theatresService.findPublicByCity(query.city);
  }

  @Roles(UserRole.THEATRE_ADMIN, UserRole.SUPER_ADMIN)
  @Get('mine')
  findMine(@CurrentUser() user: AuthUser) {
    return this.theatresService.findMine(user.id, user.role);
  }

  @Roles(UserRole.THEATRE_ADMIN, UserRole.SUPER_ADMIN)
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createTheatreSchema)) body: CreateTheatreInput,
  ) {
    return this.theatresService.create(
      user.id,
      body,
      user.role === UserRole.SUPER_ADMIN,
    );
  }

  @Roles(UserRole.THEATRE_ADMIN, UserRole.SUPER_ADMIN)
  @Patch(':id')
  update(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createTheatreSchema.partial()))
    body: Partial<CreateTheatreInput>,
  ) {
    return this.theatresService.update(id, user.id, user.role, body);
  }
}