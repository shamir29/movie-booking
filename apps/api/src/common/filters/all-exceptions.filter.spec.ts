import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { ZodValidationPipe } from '../pipes/zod-validation.pipe';
import {
  SimpleCircuitBreaker,
  withRetryAndTimeout,
} from '../utils/resilient-call';

describe('Phase 2 Error Handling, Strict Zod Pipe & Resilience', () => {
  function runFilter(err: unknown) {
    const filter = new AllExceptionsFilter();
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({
          method: 'POST',
          url: '/api/v1/bookings/lock',
          requestId: 'req-test-1234',
          headers: { 'x-request-id': 'req-test-1234' },
        }),
      }),
    };
    filter.catch(err, host as never);
    return {
      statusCode: (status.mock.calls[0] as unknown[])[0] as number,
      body: (json.mock.calls[0] as unknown[])[0] as Record<string, unknown>,
    };
  }

  it('maps Prisma P2002/P2025/P2034, JWT, Zod, and Redis errors to unified envelope', () => {
    const p2002 = runFilter(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: '5.22.0',
      }),
    );
    expect(p2002.statusCode).toBe(409);
    expect(p2002.body.code).toBe('CONFLICT');
    expect(p2002.body.requestId).toBe('req-test-1234');

    const p2025 = runFilter(
      new Prisma.PrismaClientKnownRequestError('missing', {
        code: 'P2025',
        clientVersion: '5.22.0',
      }),
    );
    expect(p2025.statusCode).toBe(404);
    expect(p2025.body.code).toBe('NOT_FOUND');

    const p2034 = runFilter(
      new Prisma.PrismaClientKnownRequestError('tx conflict', {
        code: 'P2034',
        clientVersion: '5.22.0',
      }),
    );
    expect(p2034.statusCode).toBe(409);
    expect(p2034.body.code).toBe('TRANSACTION_CONFLICT');

    const jwtErr = Object.assign(new Error('jwt expired'), {
      name: 'TokenExpiredError',
    });
    expect(runFilter(jwtErr).statusCode).toBe(401);

    const redisErr = new Error('Connection is closed');
    expect(runFilter(redisErr).statusCode).toBe(503);
  });

  it('rejects unknown fields in strict ZodValidationPipe', () => {
    const pipe = new ZodValidationPipe(z.object({ email: z.string().email() }));
    expect(pipe.transform({ email: 'a@b.com' })).toEqual({ email: 'a@b.com' });
    expect(() =>
      pipe.transform({ email: 'a@b.com', role: 'SUPER_ADMIN' }),
    ).toThrow(BadRequestException);
  });

  it('retries transient external calls and opens circuit breaker cleanly', async () => {
    let attempts = 0;
    const ok = await withRetryAndTimeout(
      async () => {
        attempts += 1;
        if (attempts < 2) throw new Error('Transient 502');
        return 'recovered';
      },
      { timeoutMs: 1000, retries: 2, baseDelayMs: 10, label: 'test-op' },
    );
    expect(ok).toBe('recovered');
    expect(attempts).toBe(2);

    const cb = new SimpleCircuitBreaker(2, 5000);
    expect(cb.isOpen()).toBe(false);
    cb.recordFailure();
    expect(cb.isOpen()).toBe(false);
    cb.recordFailure();
    expect(cb.isOpen()).toBe(true);
    cb.recordSuccess();
    expect(cb.isOpen()).toBe(false);
  });
});