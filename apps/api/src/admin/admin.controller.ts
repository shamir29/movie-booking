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
import { MovieStatus, UserRole as PrismaUserRole } from '@prisma/client';
import {
  approveTheatreSchema,
  CreateMovieInput,
  createMovieSchema,
  idParamSchema,
  importTmdbSchema,
  moderateUserSchema,
  refundBookingSchema,
  searchQuerySchema,
  updateMovieStatusSchema,
  UserRole,
} from '@lumora/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AdminService } from './admin.service';

@ApiTags('admin')
@Roles(UserRole.SUPER_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Post('movies')
  createMovie(
    @Body(new ZodValidationPipe(createMovieSchema)) body: CreateMovieInput,
  ) {
    return this.adminService.createMovie(body);
  }

  @Patch('movies/:id/status')
  updateMovieStatus(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateMovieStatusSchema))
    body: { status: MovieStatus },
  ) {
    return this.adminService.updateMovieStatus(id, body.status);
  }

  @Get('tmdb/search')
  searchTmdb(
    @Query(new ZodValidationPipe(searchQuerySchema)) query: { q: string },
  ) {
    return this.adminService.searchTmdb(query.q);
  }

  @Post('tmdb/import')
  importTmdb(
    @Body(new ZodValidationPipe(importTmdbSchema)) body: { tmdbId: number },
  ) {
    return this.adminService.importFromTmdb(body.tmdbId);
  }

  @Get('theatres')
  listTheatres() {
    return this.adminService.listTheatres();
  }

  @Patch('theatres/:id/approve')
  approveTheatre(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(approveTheatreSchema))
    body: { isApproved: boolean },
  ) {
    return this.adminService.approveTheatre(id, body.isApproved);
  }

  @Get('users')
  listUsers() {
    return this.adminService.listUsers();
  }

  @Patch('users/:id')
  moderateUser(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(moderateUserSchema))
    body: { role?: UserRole; isActive?: boolean },
  ) {
    return this.adminService.moderateUser(id, {
      role: body.role as PrismaUserRole | undefined,
      isActive: body.isActive,
    });
  }

  @Get('refunds')
  listRefunds() {
    return this.adminService.listRefundsAndDisputes();
  }

  @Post('refunds/:bookingId/process')
  processRefund(
    @Param('bookingId', new ZodValidationPipe(idParamSchema)) bookingId: string,
    @Body(new ZodValidationPipe(refundBookingSchema))
    body?: { reason?: string },
  ) {
    return this.adminService.adminRefundBooking(bookingId, body?.reason);
  }
}
