import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateTheatreInput, UserRole } from '@lumora/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class TheatresService {
  constructor(private readonly prisma: PrismaService) {}

  async findPublicByCity(city?: string) {
    return this.prisma.theatre.findMany({
      where: {
        isApproved: true,
        isActive: true,
        ...(city ? { city: { equals: city, mode: 'insensitive' } } : {}),
      },
      include: {
        screens: {
          select: { id: true, name: true, totalSeats: true },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async findMine(ownerId: string, role: UserRole) {
    return this.prisma.theatre.findMany({
      where: role === UserRole.SUPER_ADMIN ? {} : { ownerId },
      include: {
        screens: {
          include: {
            _count: { select: { seats: true, shows: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(ownerId: string, input: CreateTheatreInput, autoApprove = false) {
    return this.prisma.theatre.create({
      data: {
        ...input,
        ownerId,
        isApproved: autoApprove,
      },
    });
  }

  async update(
    id: string,
    actorId: string,
    role: UserRole,
    input: Partial<CreateTheatreInput>,
  ) {
    const theatre = await this.prisma.theatre.findUnique({ where: { id } });
    if (!theatre) throw new NotFoundException('Theatre not found');
    if (role !== UserRole.SUPER_ADMIN && theatre.ownerId !== actorId) {
      throw new ForbiddenException('You do not own this theatre');
    }
    return this.prisma.theatre.update({
      where: { id },
      data: input,
    });
  }
}
