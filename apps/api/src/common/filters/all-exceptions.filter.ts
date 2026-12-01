import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { ThrottlerException } from '@nestjs/throttler';
import { ZodError } from 'zod';
import { ApiError } from '../utils/errors';

const STATUS_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  422: 'VALIDATION_FAILED',
  423: 'ACCOUNT_LOCKED',
  429: 'RATE_LIMITED',
  500: 'INTERNAL',
  503: 'NOT_READY',
};

interface BodyParserError extends Error {
  type: string;
  status: number;
}

function isBodyParserError(exception: unknown): exception is BodyParserError {
  if (!exception || typeof exception !== 'object') return false;
  const e = exception as Partial<BodyParserError>;
  return typeof e.type === 'string' && e.type.startsWith('entity.') && typeof e.status === 'number' && e.status >= 400 && e.status < 500;
}

/** Renders every error in the standard envelope (backend-plan 6.1.4). */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { id?: string }>();
    const res = ctx.getResponse<Response>();
    const requestId = req.id ?? (typeof req.headers?.['x-request-id'] === 'string' ? req.headers['x-request-id'] : randomUUID());

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL';
    let message = 'Internal server error';
    let details: unknown[] | undefined;

    if (exception instanceof ApiError) {
      status = exception.getStatus();
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof ThrottlerException) {
      status = HttpStatus.TOO_MANY_REQUESTS;
      code = 'RATE_LIMITED';
      message = 'Too many requests. Try again later.';
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse() as Record<string, unknown> | string;
      code = STATUS_CODES[status] ?? 'ERROR';
      if (typeof body === 'object' && body) {
        if (typeof body.code === 'string') code = body.code;
        message = typeof body.message === 'string' ? body.message : exception.message;
        if (Array.isArray(body.details)) details = body.details;
        if (Array.isArray(body.message)) {
          code = 'VALIDATION_FAILED';
          details = body.message.map((m) => ({ field: 'body', message: String(m) }));
          message = 'Validation failed';
        }
      } else {
        message = exception.message;
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2025') {
        status = 404;
        code = 'NOT_FOUND';
        message = 'Resource not found';
      } else if (exception.code === 'P2002') {
        // A unique slug that another request took between the check and the write is the same conflict as SLUG_TAKEN.
        const target = (exception.meta as { target?: unknown } | undefined)?.target;
        const onSlug = Array.isArray(target) ? target.includes('slug') : typeof target === 'string' && target.includes('slug');
        status = 409;
        code = onSlug ? 'SLUG_TAKEN' : 'CONFLICT';
        message = onSlug ? 'This slug is already used by another item (possibly in the trash)' : 'A unique value already exists';
      } else if (exception.code === 'P2023') {
        // Malformed identifier in the path (for example a non-UUID id): nothing can match it.
        status = 404;
        code = 'NOT_FOUND';
        message = 'Resource not found';
      } else if (exception.code === 'P2003') {
        status = 409;
        code = 'CONFLICT';
        message = 'The record is still referenced by other content';
      } else {
        this.logger.error({ requestId, err: exception.code }, 'database error');
      }
    } else if (exception instanceof ZodError) {
      // Validation that was not turned into an ApiError by its caller: always a 422 with field paths.
      status = HttpStatus.UNPROCESSABLE_ENTITY;
      code = 'VALIDATION_FAILED';
      message = 'Validation failed';
      details = exception.issues.map((i) => ({ field: i.path.join('.') || 'body', message: i.message, code: i.code }));
    } else if (isBodyParserError(exception)) {
      // Errors from express body-parser (json, urlencoded) carry a type and a status of their own.
      status = exception.status;
      code = STATUS_CODES[status] ?? 'BAD_REQUEST';
      message = exception.type === 'entity.too.large' ? 'The request body is larger than the allowed limit' : exception.type === 'entity.parse.failed' ? 'Malformed JSON body' : exception.message;
    } else if (exception instanceof SyntaxError && 'body' in (exception as object)) {
      status = 400;
      code = 'BAD_REQUEST';
      message = 'Malformed JSON body';
    }

    const known = exception instanceof ApiError || exception instanceof HttpException;
    if (status >= 500 && !known) {
      this.logger.error(
        { requestId, path: req.url, err: exception instanceof Error ? exception.stack : String(exception) },
        'unhandled error',
      );
      code = 'INTERNAL';
      message = 'Internal server error';
      details = undefined;
    } else if (status >= 500) {
      this.logger.warn({ requestId, code, path: req.url }, 'service unavailable');
    }

    if (status >= 400) {
      // An error must never be cached by a shared cache, whatever the route set before.
      res.setHeader('Cache-Control', 'no-store');
    }

    if (status === 429) {
      const seconds = exception instanceof ApiError && exception.retryAfterSeconds ? exception.retryAfterSeconds : 60;
      if (!res.getHeader('Retry-After')) res.setHeader('Retry-After', String(Math.max(1, Math.ceil(seconds))));
    }

    res.status(status).json({
      statusCode: status,
      code,
      message,
      ...(details && details.length ? { details } : {}),
      requestId,
      timestamp: new Date().toISOString(),
      path: req.originalUrl ?? req.url,
    });
  }
}
