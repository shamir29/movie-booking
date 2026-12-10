import { INestApplicationContext, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';

export class RedisIoAdapter extends IoAdapter {
  private adapterConstructor?: ReturnType<typeof createAdapter>;
  private pubClient?: Redis;
  private subClient?: Redis;
  private readonly logger = new Logger(RedisIoAdapter.name);

  constructor(
    app: INestApplicationContext,
    private readonly configService: ConfigService,
  ) {
    super(app);
  }

  private waitForReady(client: Redis): Promise<void> {
    if (client.status === 'ready') return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Socket.IO Redis adapter connect timeout')),
        5000,
      );
      client.once('ready', () => {
        clearTimeout(timer);
        resolve();
      });
      client.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  async connectToRedis(): Promise<void> {
    const url =
      this.configService.get<string>('REDIS_URL') || 'redis://localhost:6379';
    this.pubClient = new Redis(url, { maxRetriesPerRequest: 3 });
    this.subClient = this.pubClient.duplicate();
    this.pubClient.on('error', (err) =>
      this.logger.warn(`Socket.IO Redis pub warning: ${err.message}`),
    );
    this.subClient.on('error', (err) =>
      this.logger.warn(`Socket.IO Redis sub warning: ${err.message}`),
    );
    await Promise.all([
      this.waitForReady(this.pubClient),
      this.waitForReady(this.subClient),
    ]);
    this.adapterConstructor = createAdapter(this.pubClient, this.subClient);
    this.logger.log('Socket.IO Redis adapter connected');
  }

  createIOServer(
    port: number,
    options?: Parameters<IoAdapter['createIOServer']>[1],
  ) {
    const server = super.createIOServer(port, options);
    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor);
    }
    return server;
  }

  override async close(...args: Parameters<IoAdapter['close']>): Promise<void> {
    await super.close(...args);
    await Promise.all([
      this.pubClient?.quit().catch(() => undefined),
      this.subClient?.quit().catch(() => undefined),
    ]);
  }
}