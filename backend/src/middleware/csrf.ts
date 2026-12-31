import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { ForbiddenError } from '../shared/errors/AppError.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Mitigates CSRF attacks on cookie-authenticated mutations by verifying that any
 * browser-supplied Origin or Referer header matches our configured frontend origin.
 */
export function requireOriginCheck(req: Request, _res: Response, next: NextFunction): void {
  if (!MUTATING_METHODS.has(req.method)) {
    next();
    return;
  }

  const fetchSite = req.header('sec-fetch-site')?.toLowerCase();
  if (fetchSite === 'cross-site') {
    next(new ForbiddenError('Cross-site mutating request rejected'));
    return;
  }

  const expectedOrigin = new URL(env.CORS_ORIGIN).origin;
  const originHeader = req.header('origin');
  const refererHeader = req.header('referer');

  if (originHeader) {
    if (originHeader !== expectedOrigin) {
      next(new ForbiddenError('Request origin is not permitted'));
      return;
    }
    next();
    return;
  }

  if (refererHeader) {
    try {
      const refererOrigin = new URL(refererHeader).origin;
      if (refererOrigin !== expectedOrigin) {
        next(new ForbiddenError('Request referer is not permitted'));
        return;
      }
    } catch {
      next(new ForbiddenError('Malformed referer header'));
      return;
    }
  }

  next();
}
