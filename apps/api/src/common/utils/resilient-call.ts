import { Logger } from '@nestjs/common';

export interface RetryOptions {
  timeoutMs?: number;
  retries?: number;
  baseDelayMs?: number;
  label: string;
  logger?: Logger;
}

export async function withRetryAndTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 8000;
  const retries = options.retries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 250;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const result = await Promise.race([
        operation(controller.signal),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener(
            'abort',
            () => reject(new Error(`${options.label} timed out after ${timeoutMs}ms`)),
            { once: true },
          );
        }),
      ]);
      clearTimeout(timer);
      return result;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < retries) {
        const jitter = Math.floor(Math.random() * 100);
        const delay = baseDelayMs * Math.pow(2, attempt) + jitter;
        options.logger?.warn(
          `${options.label} failed (attempt ${attempt + 1}/${retries + 1}): ${(err as Error).message}; retrying in ${delay}ms`,
        );
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastError;
}

export class SimpleCircuitBreaker {
  private failures = 0;
  private openedUntil = 0;

  constructor(
    private readonly failureThreshold = 3,
    private readonly cooldownMs = 60_000,
  ) {}

  isOpen(): boolean {
    if (this.openedUntil === 0) return false;
    if (Date.now() >= this.openedUntil) {
      this.openedUntil = 0;
      this.failures = 0;
      return false;
    }
    return true;
  }

  recordSuccess(): void {
    this.failures = 0;
    this.openedUntil = 0;
  }

  recordFailure(): void {
    this.failures += 1;
    if (this.failures >= this.failureThreshold) {
      this.openedUntil = Date.now() + this.cooldownMs;
    }
  }
}