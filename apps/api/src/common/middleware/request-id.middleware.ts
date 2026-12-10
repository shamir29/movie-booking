import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';

const VALID_REQUEST_ID = /^[a-zA-Z0-9._-]{8,128}$/;

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(
    req: Request & { requestId?: string; id?: string },
    res: Response,
    next: NextFunction,
  ): void {
    const incoming = req.headers['x-request-id'];
    const rawId = typeof incoming === 'string' ? incoming.trim() : '';
    const requestId = VALID_REQUEST_ID.test(rawId) ? rawId : randomUUID();

    req.requestId = requestId;
    req.id = requestId;
    req.headers['x-request-id'] = requestId;
    res.setHeader('x-request-id', requestId);
    next();
  }
}