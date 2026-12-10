import {
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

const ACQUIRE_MULTI_LOCK_LUA = `
for i = 1, #KEYS do
  if redis.call("exists", KEYS[i]) == 1 then
    return 0
  end
end
local ttl = tonumber(ARGV[2])
for i = 1, #KEYS do
  redis.call("set", KEYS[i], ARGV[1], "EX", ttl)
end
return 1
`;

const RELEASE_MULTI_LOCK_LUA = `
local deleted = 0
for i = 1, #KEYS do
  if redis.call("get", KEYS[i]) == ARGV[1] then
    deleted = deleted + redis.call("del", KEYS[i])
  end
end
return deleted
`;

const EXTEND_MULTI_LOCK_LUA = `
for i = 1, #KEYS do
  if redis.call("get", KEYS[i]) ~= ARGV[1] then
    return 0
  end
end
local ttl = tonumber(ARGV[2])
for i = 1, #KEYS do
  redis.call("expire", KEYS[i], ttl)
end
return 1
`;

export type LockVerificationStatus = 'VALID' | 'EXPIRED' | 'TAKEN';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  public readonly client: Redis;

  constructor(private readonly configService: ConfigService) {
    const url =
      this.configService.get<string>('REDIS_URL') || 'redis://localhost:6379';
    this.client = new Redis(url, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      retryStrategy: (times) => Math.min(times * 100, 3000),
    });

    this.client.on('error', (err) => {
      this.logger.warn(`Redis connection warning: ${err.message}`);
    });
  }

  seatLockKey(showId: string, seatId: string): string {
    return `show:${showId}:seat:${seatId}`;
  }

  buildLockValue(userId: string, lockToken: string): string {
    return `${userId}:${lockToken}`;
  }

  extractLockUserId(rawLockValue: string | null): string | null {
    if (!rawLockValue) return null;
    const idx = rawLockValue.indexOf(':');
    return idx === -1 ? rawLockValue : rawLockValue.slice(0, idx);
  }

  private assertReady(): void {
    if (this.client.status !== 'ready') {
      throw new ServiceUnavailableException(
        'Seat locking service is temporarily unavailable. Please try again shortly.',
      );
    }
  }

  private async runFailClosed<T>(fn: () => Promise<T>): Promise<T> {
    this.assertReady();
    try {
      return await Promise.race([
        fn(),
        new Promise<never>((_, reject) =>
          setTimeout(
            () =>
              reject(
                new ServiceUnavailableException(
                  'Seat locking service timed out. Please try again shortly.',
                ),
              ),
            3000,
          ),
        ),
      ]);
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err;
      this.logger.error(`Redis lock error: ${(err as Error).message}`);
      throw new ServiceUnavailableException(
        'Seat locking service is temporarily unavailable. Please try again shortly.',
      );
    }
  }

  async acquireSeatLock(
    showId: string,
    seatId: string,
    lockValue: string,
    ttlSeconds: number,
  ): Promise<boolean> {
    return this.runFailClosed(async () => {
      const key = this.seatLockKey(showId, seatId);
      const res = await this.client.set(key, lockValue, 'EX', ttlSeconds, 'NX');
      return res === 'OK';
    });
  }

  async acquireSeatLocks(
    showId: string,
    seatIds: string[],
    lockValue: string,
    ttlSeconds: number,
  ): Promise<boolean> {
    if (seatIds.length === 0) return true;
    const keys = seatIds.map((id) => this.seatLockKey(showId, id));
    return this.runFailClosed(async () => {
      const result = await this.client.eval(
        ACQUIRE_MULTI_LOCK_LUA,
        keys.length,
        ...keys,
        lockValue,
        String(ttlSeconds),
      );
      return Number(result) === 1;
    });
  }

  async releaseSeatLock(
    showId: string,
    seatId: string,
    lockValue: string,
  ): Promise<boolean> {
    const key = this.seatLockKey(showId, seatId);
    const result = await this.client.eval(RELEASE_LOCK_LUA, 1, key, lockValue);
    return Number(result) === 1;
  }

  async releaseSeatLocks(
    showId: string,
    seatIds: string[],
    lockValue: string,
  ): Promise<number> {
    if (seatIds.length === 0) return 0;
    const keys = seatIds.map((id) => this.seatLockKey(showId, id));
    const result = await this.client.eval(
      RELEASE_MULTI_LOCK_LUA,
      keys.length,
      ...keys,
      lockValue,
    );
    return Number(result);
  }

  async extendSeatLocks(
    showId: string,
    seatIds: string[],
    lockValue: string,
    ttlSeconds: number,
  ): Promise<boolean> {
    if (seatIds.length === 0) return true;
    const keys = seatIds.map((id) => this.seatLockKey(showId, id));
    return this.runFailClosed(async () => {
      const result = await this.client.eval(
        EXTEND_MULTI_LOCK_LUA,
        keys.length,
        ...keys,
        lockValue,
        String(ttlSeconds),
      );
      return Number(result) === 1;
    });
  }

  async verifySeatLocks(
    showId: string,
    seatIds: string[],
    expectedLockValue: string,
  ): Promise<LockVerificationStatus> {
    if (seatIds.length === 0) return 'VALID';
    const keys = seatIds.map((id) => this.seatLockKey(showId, id));
    const values = await this.runFailClosed(() => this.client.mget(...keys));

    let allMatch = true;
    for (const val of values) {
      if (val && val !== expectedLockValue) {
        return 'TAKEN';
      }
      if (!val) {
        allMatch = false;
      }
    }
    return allMatch ? 'VALID' : 'EXPIRED';
  }

  async forceReleaseSeatLock(showId: string, seatId: string): Promise<void> {
    await this.client.del(this.seatLockKey(showId, seatId));
  }

  async getSeatLocksForShow(
    showId: string,
    seatIds: string[],
  ): Promise<Record<string, string | null>> {
    if (seatIds.length === 0) return {};
    const keys = seatIds.map((id) => this.seatLockKey(showId, id));
    const values = await this.client.mget(...keys);
    const result: Record<string, string | null> = {};
    seatIds.forEach((id, idx) => {
      result[id] = this.extractLockUserId(values[idx] ?? null);
    });
    return result;
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  }

  async setJson<T>(key: string, value: T, ttlSeconds = 60): Promise<void> {
    await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  }

  async delByPattern(pattern: string): Promise<void> {
    let cursor = '0';
    do {
      const [nextCursor, keys] = await this.client.scan(
        cursor,
        'MATCH',
        pattern,
        'COUNT',
        100,
      );
      cursor = nextCursor;
      if (keys.length > 0) {
        await this.client.del(...keys);
      }
    } while (cursor !== '0');
  }

  async onModuleDestroy() {
    if (this.client.status !== 'end') {
      await this.client.quit().catch(() => undefined);
    }
  }
}