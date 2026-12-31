import type { NextFunction, Request, Response } from 'express';
import { logger } from '../config/logger.js';

const SLOW_REQUEST_WARN_MS = 250;

/**
 * Instruments HTTP response latency with `X-Response-Time` header and logs slow requests (>= 250ms).
 */
export function requestTimingMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const startedAt = process.hrtime.bigint();
  const originalWriteHead = res.writeHead.bind(res);

  res.writeHead = ((...args: Parameters<Response['writeHead']>) => {
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    if (!res.headersSent) {
      res.setHeader('X-Response-Time', `${elapsedMs.toFixed(2)}ms`);
    }
    return originalWriteHead(...args);
  }) as Response['writeHead'];

  res.on('finish', () => {
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    if (elapsedMs >= SLOW_REQUEST_WARN_MS) {
      logger.warn(
        {
          requestId: req.requestId,
          method: req.method,
          path: req.originalUrl,
          statusCode: res.statusCode,
          durationMs: Number(elapsedMs.toFixed(2)),
        },
        'Slow HTTP request detected',
      );
    }
  });

  next();
}
