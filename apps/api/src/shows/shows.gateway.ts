import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { SeatAvailabilityStatus, UserRole } from '@lumora/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

export interface SeatUpdatePayload {
  showId: string;
  seatIds: string[];
  status: SeatAvailabilityStatus;
  lockedByUserId?: string;
}

interface SocketUser {
  id: string;
  email: string;
  role: UserRole;
}

interface SocketHoldState {
  showId: string;
  userId: string;
  seatIds: Set<string>;
  inCheckout: boolean;
}

const joinLeaveSchema = z.object({
  showId: z.string().min(1).max(64),
});

const seatsHoldSchema = z.object({
  showId: z.string().min(1).max(64),
  seatIds: z.array(z.string().min(1).max(64)).max(20),
});

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) result[key] = val;
  }
  return result;
}

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGINS
      ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim())
      : ['http://localhost:3000'],
    credentials: true,
  },
})
export class ShowsGateway implements OnGatewayInit, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(ShowsGateway.name);
  private readonly socketSeatHolds = new Map<string, SocketHoldState>();
  private readonly rateWindows = new Map<string, number[]>();
  private readonly MAX_EVENTS_PER_WINDOW = 25;
  private readonly RATE_WINDOW_MS = 10_000;

  constructor(
    private readonly redis: RedisService,
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  afterInit(server: Server): void {
    server.use(async (socket, next) => {
      try {
        const cookies = parseCookieHeader(socket.handshake.headers.cookie);
        const authHeader = socket.handshake.headers.authorization;
        const bearerToken =
          typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
            ? authHeader.slice(7)
            : undefined;
        const token =
          cookies.access_token ||
          (typeof socket.handshake.auth?.token === 'string'
            ? socket.handshake.auth.token
            : undefined) ||
          bearerToken;

        if (!token) {
          return next(new Error('Unauthorized'));
        }

        const secret =
          this.configService.get<string>('JWT_ACCESS_SECRET') ||
          'dev-access-secret-min-32-characters-long';
        const payload = await this.jwtService.verifyAsync<{
          sub: string;
          email: string;
          role: UserRole;
        }>(token, { secret });

        const user = await this.prisma.user.findUnique({
          where: { id: payload.sub },
          select: { id: true, email: true, role: true, isActive: true },
        });
        if (!user || !user.isActive) {
          return next(new Error('Unauthorized'));
        }

        socket.data.user = {
          id: user.id,
          email: user.email,
          role: user.role as UserRole,
        } satisfies SocketUser;

        return next();
      } catch {
        return next(new Error('Unauthorized'));
      }
    });
  }

  private isRateLimited(socketId: string): boolean {
    const now = Date.now();
    const recent = (this.rateWindows.get(socketId) || []).filter(
      (ts) => now - ts < this.RATE_WINDOW_MS,
    );
    if (recent.length >= this.MAX_EVENTS_PER_WINDOW) {
      this.rateWindows.set(socketId, recent);
      return true;
    }
    recent.push(now);
    this.rateWindows.set(socketId, recent);
    return false;
  }

  @SubscribeMessage('join:show')
  async handleJoinShow(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: unknown,
  ) {
    const socketUser = client.data.user as SocketUser | undefined;
    if (!socketUser) return { error: 'Unauthorized' };
    if (this.isRateLimited(client.id)) {
      return { error: 'Rate limit exceeded' };
    }

    const parsed = joinLeaveSchema.safeParse(data);
    if (!parsed.success) return { error: 'Invalid showId' };

    const show = await this.prisma.show.findUnique({
      where: { id: parsed.data.showId },
      select: {
        id: true,
        isActive: true,
        screen: { select: { theatre: { select: { isApproved: true, isActive: true } } } },
      },
    });
    if (
      !show ||
      !show.isActive ||
      !show.screen.theatre.isApproved ||
      !show.screen.theatre.isActive
    ) {
      return { error: 'Show not found or inactive' };
    }

    const room = `show:${show.id}`;
    await client.join(room);
    const existing = this.socketSeatHolds.get(client.id);
    this.socketSeatHolds.set(client.id, {
      showId: show.id,
      userId: socketUser.id,
      seatIds: existing?.seatIds || new Set(),
      inCheckout: false,
    });
    return { joined: room };
  }

  @SubscribeMessage('leave:show')
  handleLeaveShow(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: unknown,
  ) {
    if (this.isRateLimited(client.id)) {
      return { error: 'Rate limit exceeded' };
    }
    const parsed = joinLeaveSchema.safeParse(data);
    if (!parsed.success) return { error: 'Invalid showId' };
    client.leave(`show:${parsed.data.showId}`);
    return { left: `show:${parsed.data.showId}` };
  }

  @SubscribeMessage('seats:hold')
  handleSeatsHold(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: unknown,
  ) {
    const socketUser = client.data.user as SocketUser | undefined;
    if (!socketUser) return { error: 'Unauthorized' };
    if (this.isRateLimited(client.id)) {
      return { error: 'Rate limit exceeded' };
    }

    const parsed = seatsHoldSchema.safeParse(data);
    if (!parsed.success) return { error: 'Invalid hold payload' };
    if (!client.rooms.has(`show:${parsed.data.showId}`)) {
      return { error: 'Must join show room before registering seat holds' };
    }

    this.socketSeatHolds.set(client.id, {
      showId: parsed.data.showId,
      userId: socketUser.id,
      seatIds: new Set(parsed.data.seatIds),
      inCheckout: false,
    });
    return { ok: true };
  }

  @SubscribeMessage('checkout:entered')
  handleCheckoutEntered(@ConnectedSocket() client: Socket) {
    if (this.isRateLimited(client.id)) return { error: 'Rate limit exceeded' };
    const hold = this.socketSeatHolds.get(client.id);
    if (hold) {
      hold.inCheckout = true;
    }
    return { ok: true };
  }

  async handleDisconnect(client: Socket) {
    this.rateWindows.delete(client.id);
    const hold = this.socketSeatHolds.get(client.id);
    this.socketSeatHolds.delete(client.id);
    if (!hold || hold.inCheckout || !hold.userId || hold.seatIds.size === 0) {
      return;
    }

    const activePending = await this.prisma.booking.findMany({
      where: {
        userId: hold.userId,
        showId: hold.showId,
        status: 'PENDING',
      },
      select: { seatIds: true, lockToken: true },
    });

    const released: string[] = [];
    for (const pending of activePending) {
      const targetSeats = pending.seatIds.filter((id) => hold.seatIds.has(id));
      if (targetSeats.length === 0) continue;
      const lockValue = pending.lockToken
        ? this.redis.buildLockValue(hold.userId, pending.lockToken)
        : hold.userId;
      const count = await this.redis
        .releaseSeatLocks(hold.showId, targetSeats, lockValue)
        .catch(() => 0);
      if (count > 0) {
        released.push(...targetSeats);
      }
    }

    if (released.length > 0) {
      const uniqueReleased = Array.from(new Set(released));
      this.logger.log(
        `Auto-released ${uniqueReleased.length} locks on disconnect for show ${hold.showId}`,
      );
      this.emitSeatsUpdated(hold.showId, {
        showId: hold.showId,
        seatIds: uniqueReleased,
        status: 'AVAILABLE',
      });
    }
  }

  emitSeatsUpdated(showId: string, payload: SeatUpdatePayload) {
    if (!this.server) return;
    this.server.to(`show:${showId}`).emit('seats:updated', payload);
  }
}