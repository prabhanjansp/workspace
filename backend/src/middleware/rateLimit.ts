import rateLimit from 'express-rate-limit';
import type { ApiErrorResponse } from '../shared/types/api.js';

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests, please try again shortly.',
      },
      meta: req.requestId ? { requestId: req.requestId } : undefined,
    };
    res.status(429).json(payload);
  },
});
