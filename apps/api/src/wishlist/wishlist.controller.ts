import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { idParamSchema, wishlistToggleSchema } from '@lumora/shared';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { WishlistService } from './wishlist.service';

const wishlistBodySchema = z.preprocess(
  (v) => (v === undefined ? {} : v),
  wishlistToggleSchema.strict(),
);

@ApiTags('wishlist')
@Controller('wishlist')
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) {}

  @Get()
  findMine(@CurrentUser() user: AuthUser) {
    return this.wishlistService.findForUser(user.id);
  }

  @Post(':movieId/toggle')
  toggle(
    @CurrentUser() user: AuthUser,
    @Param('movieId', new ZodValidationPipe(idParamSchema)) movieId: string,
    @Body(new ZodValidationPipe(wishlistBodySchema))
    body: { notifyOnRelease?: boolean },
  ) {
    return this.wishlistService.toggle(
      user.id,
      movieId,
      body?.notifyOnRelease ?? true,
    );
  }
}