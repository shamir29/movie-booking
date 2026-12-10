import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateScreenInput, UserRole } from '@lumora/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ScreensService {
  constructor(private readonly prisma: PrismaService) {}

  async findByTheatre(theatreId: string) {
    return this.prisma.screen.findMany({
      where: { theatreId },
      include: {
        seats: { orderBy: [{ row: 'asc' }, { number: 'asc' }] },
      },
      orderBy: { name: 'asc' },
    });
  }

  async create(actorId: string, role: UserRole, input: CreateScreenInput) {
    const theatre = await this.prisma.theatre.findUnique({
      where: { id: input.theatreId },
    });
    if (!theatre) throw new NotFoundException('Theatre not found');
    if (role !== UserRole.SUPER_ADMIN && theatre.ownerId !== actorId) {
      throw new ForbiddenException('You do not own this theatre');
    }

    const rows = Array.from(new Set(input.seats.map((s) => s.row)));
    const maxCols = Math.max(...input.seats.map((s) => s.number));

    return this.prisma.$transaction(async (tx) => {
      const screen = await tx.screen.create({
        data: {
          theatreId: input.theatreId,
          name: input.name,
          totalSeats: input.seats.length,
          layoutConfig: { rows: rows.length, cols: maxCols },
        },
      });

      await tx.seat.createMany({
        data: input.seats.map((s) => ({
          screenId: screen.id,
          row: s.row.toUpperCase(),
          number: s.number,
          label: `${s.row.toUpperCase()}${s.number}`,
          category: s.category,
          isActive: s.isActive ?? true,
        })),
      });

      return tx.screen.findUnique({
        where: { id: screen.id },
        include: { seats: true },
      });
    });
  }

  async updateLayout(
    screenId: string,
    actorId: string,
    role: UserRole,
    seats: CreateScreenInput['seats'],
  ) {
    const screen = await this.prisma.screen.findUnique({
      where: { id: screenId },
      include: { theatre: true },
    });
    if (!screen) throw new NotFoundException('Screen not found');
    if (role !== UserRole.SUPER_ADMIN && screen.theatre.ownerId !== actorId) {
      throw new ForbiddenException('You do not own this screen');
    }

    const rows = Array.from(new Set(seats.map((s) => s.row)));
    const maxCols = Math.max(...seats.map((s) => s.number));

    return this.prisma.$transaction(async (tx) => {
      await tx.seat.deleteMany({ where: { screenId } });
      await tx.seat.createMany({
        data: seats.map((s) => ({
          screenId,
          row: s.row.toUpperCase(),
          number: s.number,
          label: `${s.row.toUpperCase()}${s.number}`,
          category: s.category,
          isActive: s.isActive ?? true,
        })),
      });
      return tx.screen.update({
        where: { id: screenId },
        data: {
          totalSeats: seats.length,
          layoutConfig: { rows: rows.length, cols: maxCols },
        },
        include: { seats: { orderBy: [{ row: 'asc' }, { number: 'asc' }] } },
      });
    });
  }
}
