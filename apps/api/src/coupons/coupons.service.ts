import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateCouponInput } from '@lumora/shared';
import { PrismaService } from '../prisma/prisma.service';
import { BookingsService } from '../bookings/bookings.service';

@Injectable()
export class CouponsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookingsService: BookingsService,
  ) {}

  findAllActive() {
    const now = new Date();
    return this.prisma.coupon.findMany({
      where: { isActive: true, validUntil: { gte: now } },
      orderBy: { createdAt: 'desc' },
    });
  }

  findAllAdmin() {
    return this.prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async create(input: CreateCouponInput) {
    const existing = await this.prisma.coupon.findUnique({
      where: { code: input.code },
    });
    if (existing) throw new ConflictException('Coupon code already exists');

    return this.prisma.coupon.create({
      data: {
        ...input,
        validFrom: new Date(input.validFrom),
        validUntil: new Date(input.validUntil),
      },
    });
  }

  async toggleActive(id: string, isActive: boolean) {
    const coupon = await this.prisma.coupon.findUnique({ where: { id } });
    if (!coupon) throw new NotFoundException('Coupon not found');
    return this.prisma.coupon.update({
      where: { id },
      data: { isActive },
    });
  }

  validate(code: string, subtotalAmount: number) {
    if (!code || subtotalAmount < 0) {
      throw new BadRequestException('Invalid coupon validation request');
    }
    return this.bookingsService.validateCoupon(code, subtotalAmount);
  }
}
