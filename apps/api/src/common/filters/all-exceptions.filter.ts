import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { ZodError } from 'zod';

const STATUS_TO_CODE: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'BAD_REQUEST',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.TOO_MANY_REQUESTS]: 'TOO_MANY_REQUESTS',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'SERVICE_UNAVAILABLE',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'INTERNAL_ERROR',
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<
      Request & { requestId?: string; id?: string }
    >();
    const requestId =
      request.requestId ||
      request.id ||
      (typeof request.headers['x-request-id'] === 'string'
        ? request.headers['x-request-id']
        : undefined) ||
      'unknown';

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Internal server error';
    let details: unknown = undefined;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
        code = STATUS_TO_CODE[statusCode] || 'HTTP_ERROR';
      } else {
        const obj = res as Record<string, unknown>;
        message =
          typeof obj.message === 'string'
            ? obj.message
            : Array.isArray(obj.message)
              ? obj.message.join(', ')
              : message;
        code =
          typeof obj.code === 'string'
            ? obj.code
            : obj.errors
              ? 'VALIDATION_ERROR'
              : STATUS_TO_CODE[statusCode] || 'HTTP_ERROR';
        if (obj.details !== undefined) {
          details = obj.details;
        } else if (obj.errors !== undefined) {
          details = obj.errors;
        }
      }
    } else if (exception instanceof ZodError) {
      statusCode = HttpStatus.BAD_REQUEST;
      code = 'VALIDATION_ERROR';
      message = 'Validation failed';
      details = exception.flatten().fieldErrors;
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        statusCode = HttpStatus.CONFLICT;
        code = 'CONFLICT';
        message = 'A conflicting record already exists';
      } else if (exception.code === 'P2025') {
        statusCode = HttpStatus.NOT_FOUND;
        code = 'NOT_FOUND';
        message = 'Requested resource was not found';
      } else if (exception.code === 'P2034') {
        statusCode = HttpStatus.CONFLICT;
        code = 'TRANSACTION_CONFLICT';
        message = 'Concurrent write conflict, please retry';
      } else if (exception.code === 'P2003') {
        statusCode = HttpStatus.BAD_REQUEST;
        code = 'INVALID_REFERENCE';
        message = 'Referenced entity does not exist';
      } else {
        statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
        code = 'DATABASE_ERROR';
        message = 'Database operation failed';
      }
      this.logger.warn(
        `[${requestId}] Prisma ${exception.code} on ${request.method} ${request.url}`,
      );
    } else if (exception instanceof Prisma.PrismaClientValidationError) {
      statusCode = HttpStatus.BAD_REQUEST;
      code = 'VALIDATION_ERROR';
      message = 'Invalid database query parameters';
    } else if (exception instanceof Error) {
      const name = exception.name || '';
      const msg = exception.message || '';
      if (
        name === 'TokenExpiredError' ||
        name === 'JsonWebTokenError' ||
        name === 'NotBeforeError'
      ) {
        statusCode = HttpStatus.UNAUTHORIZED;
        code = 'UNAUTHORIZED';
        message = 'Invalid or expired authentication token';
      } else if (
        name === 'ReplyError' ||
        msg.includes('Connection is closed') ||
        msg.includes('ECONNREFUSED') ||
        msg.includes('ETIMEDOUT')
      ) {
        statusCode = HttpStatus.SERVICE_UNAVAILABLE;
        code = 'SERVICE_UNAVAILABLE';
        message = 'Cache or background queue service is temporarily unavailable';
      } else {
        this.logger.error(
          `[${requestId}] Unhandled error on ${request.method} ${request.url}: ${msg}`,
          process.env.NODE_ENV === 'production' ? undefined : exception.stack,
        );
      }
    }

    response.status(statusCode).json({
      statusCode,
      code,
      message,
      ...(details !== undefined ? { details } : {}),
      requestId,
      timestamp: new Date().toISOString(),
    });
  }
}