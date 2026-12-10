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
  cityShowsQuerySchema,
  CreateShowInput,
  createShowSchema,
  idParamSchema,
  showListQuerySchema,
  updateShowSchema,
  UserRole,
} from '@lumora/shared';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ShowsService } from './shows.service';

@ApiTags('shows')
@Controller('shows')
export class ShowsController {
  constructor(private readonly showsService: ShowsService) {}

  @Public()
  @Get()
  findShowtimes(
    @Query(new ZodValidationPipe(showListQuerySchema))
    query: { movieId: string; city?: string; date?: string },
  ) {
    return this.showsService.findShowtimes(query);
  }

  @Public()
  @Get('by-city')
  findByCity(
    @Query(new ZodValidationPipe(cityShowsQuerySchema))
    query: { city?: string; date?: string },
  ) {
    return this.showsService.findByCityAndDate(query);
  }

  @Roles(UserRole.THEATRE_ADMIN, UserRole.SUPER_ADMIN)
  @Get('admin/list')
  getAdminShows(@CurrentUser() user: AuthUser) {
    return this.showsService.getAdminShows(user.id, user.role);
  }

  @Public()
  @Get(':id')
  findOne(@Param('id', new ZodValidationPipe(idParamSchema)) id: string) {
    return this.showsService.findOne(id);
  }

  @Roles(UserRole.THEATRE_ADMIN, UserRole.SUPER_ADMIN)
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createShowSchema)) body: CreateShowInput,
  ) {
    return this.showsService.create(user.id, user.role, body);
  }

  @Roles(UserRole.THEATRE_ADMIN, UserRole.SUPER_ADMIN)
  @Patch(':id')
  update(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateShowSchema))
    body: {
      priceRegular?: number;
      pricePremium?: number;
      priceRecliner?: number;
      isActive?: boolean;
    },
  ) {
    return this.showsService.updatePricing(id, user.id, user.role, body);
  }
}