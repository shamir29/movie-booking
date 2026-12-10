import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CreateCouponInput,
  createCouponSchema,
  idParamSchema,
  toggleActiveSchema,
  UserRole,
  validateCouponSchema,
} from '@lumora/shared';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { CouponsService } from './coupons.service';

@ApiTags('coupons')
@Controller('coupons')
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Public()
  @Get('active')
  findActive() {
    return this.couponsService.findAllActive();
  }

  @Post('validate')
  validate(
    @Body(new ZodValidationPipe(validateCouponSchema))
    body: { code: string; subtotalAmount: number },
  ) {
    return this.couponsService.validate(body.code, body.subtotalAmount);
  }

  @Roles(UserRole.SUPER_ADMIN)
  @Get()
  findAllAdmin() {
    return this.couponsService.findAllAdmin();
  }

  @Roles(UserRole.SUPER_ADMIN)
  @Post()
  create(
    @Body(new ZodValidationPipe(createCouponSchema)) body: CreateCouponInput,
  ) {
    return this.couponsService.create(body);
  }

  @Roles(UserRole.SUPER_ADMIN)
  @Patch(':id/toggle')
  toggle(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(toggleActiveSchema)) body: { isActive: boolean },
  ) {
    return this.couponsService.toggleActive(id, body.isActive);
  }
}
