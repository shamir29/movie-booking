import { InjectQueue } from '@nestjs/bullmq';
import {
  Controller,
  Get,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Queue } from 'bullmq';
import { Public } from './common/decorators/public.decorator';
import { PrismaService } from './prisma/prisma.service';
import { RedisService } from './redis/redis.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    @InjectQueue('booking-expiry') private readonly bookingExpiryQueue: Queue,
  ) {}

  @Public()
  @Get('live')
  live() {
    return {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Get('ready')
  async ready() {
    let db = 'ok';
    let redis = 'ok';
    let queue = 'ok';

    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      db = 'error';
    }

    try {
      await this.redis.client.ping();
    } catch {
      redis = 'error';
    }

    try {
      await this.bookingExpiryQueue.getJobCounts();
    } catch {
      queue = 'error';
    }

    const healthy = db === 'ok' && redis === 'ok' && queue === 'ok';
    const body = {
      status: healthy ? 'ok' : 'degraded',
      db,
      redis,
      queue,
      timestamp: new Date().toISOString(),
    };

    if (!healthy) {
      throw new ServiceUnavailableException({
        code: 'NOT_READY',
        message: 'Service dependencies not ready',
        details: body,
      });
    }

    return body;
  }

  @Public()
  @Get()
  async check() {
    return this.ready();
  }
}