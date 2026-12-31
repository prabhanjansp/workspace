import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import { env } from '../config/env.js';
import type { ApiErrorResponse } from '../shared/types/api.js';

export interface CreateRateLimiterOptions {
  windowMs: number;
  max: number;
  testMax?: number;
  message: string;
}

/**
 * Factory for consistent 429 JSON error formatting across global, auth, search, and upload routes.
 */
export function createRateLimiter(options: CreateRateLimiterOptions): RateLimitRequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    max: env.NODE_ENV === 'test' ? (options.testMax ?? Math.max(options.max * 20, 1000)) : options.max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      const payload: ApiErrorResponse = {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: options.message,
        },
        meta: req.requestId ? { requestId: req.requestId } : undefined,
      };
      res.status(429).json(payload);
    },
  });
}

export const apiRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  testMax: 5000,
  message: 'Too many requests, please try again shortly.',
});

export const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  testMax: 1000,
  message: 'Too many authentication attempts. Please wait and try again.',
});

export const searchRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  testMax: 1000,
  message: 'Too many search requests. Please pause briefly and try again.',
});

export const uploadRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  testMax: 1000,
  message: 'Too many upload requests. Please try again shortly.',
});

export const aiRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 40,
  testMax: 1000,
  message: 'Too many AI requests. Please wait a moment before trying again.',
});
