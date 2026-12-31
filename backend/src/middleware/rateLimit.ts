import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import type { ApiErrorResponse } from '../shared/types/api.js';

function createRateLimitResponse(message: string) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'test' ? 5000 : 300,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      const payload: ApiErrorResponse = {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message,
        },
        meta: req.requestId ? { requestId: req.requestId } : undefined,
      };
      res.status(429).json(payload);
    },
  });
}

export const apiRateLimiter = createRateLimitResponse(
  'Too many requests, please try again shortly.',
);

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts. Please wait and try again.',
      },
      meta: req.requestId ? { requestId: req.requestId } : undefined,
    };
    res.status(429).json(payload);
  },
});
