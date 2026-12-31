import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../shared/errors/AppError.js';
import type { ApiErrorResponse } from '../shared/types/api.js';

/**
 * Translates operational errors, Zod validation failures, Prisma constraint errors,
 * and unexpected crashes into a single safe API response envelope.
 */
export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const meta = req.requestId ? { requestId: req.requestId } : undefined;

  if (err instanceof AppError) {
    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
      meta,
    };
    res.status(err.statusCode).json(body);
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join('.') || undefined,
      message: issue.message,
    }));

    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details,
      },
      meta,
    };
    res.status(400).json(body);
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const body: ApiErrorResponse = {
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'A record with this unique value already exists.',
        },
        meta,
      };
      res.status(409).json(body);
      return;
    }

    if (err.code === 'P2025') {
      const body: ApiErrorResponse = {
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Requested record was not found.',
        },
        meta,
      };
      res.status(404).json(body);
      return;
    }
  }

  logger.error(
    {
      err,
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
    },
    'Unhandled application error',
  );

  const body: ApiErrorResponse = {
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message:
        env.NODE_ENV === 'production'
          ? 'An unexpected internal error occurred.'
          : err instanceof Error
            ? err.message
            : 'An unexpected internal error occurred.',
    },
    meta,
  };
  res.status(500).json(body);
}
