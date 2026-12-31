import type { NextFunction, Request, RequestHandler, Response } from 'express';
import helmet from 'helmet';
import { env } from '../config/env.js';
import { ValidationError } from '../shared/errors/AppError.js';

const FORBIDDEN_PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function deriveWebSocketOrigin(httpOrigin: string): string {
  try {
    const parsed = new URL(httpOrigin);
    parsed.protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return parsed.origin;
  } catch {
    return httpOrigin;
  }
}

/**
 * Configures Helmet security headers including strict Content-Security-Policy,
 * Referrer-Policy, X-Frame-Options: DENY, and production HSTS.
 */
export function createHelmetMiddleware(): RequestHandler {
  const s3Origin = env.S3_ENDPOINT ? new URL(env.S3_ENDPOINT).origin : null;
  const corsWsOrigin = deriveWebSocketOrigin(env.CORS_ORIGIN);

  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:', ...(s3Origin ? [s3Origin] : [])],
        connectSrc: ["'self'", env.CORS_ORIGIN, corsWsOrigin, ...(s3Origin ? [s3Origin] : [])],
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: env.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true } : false,
  });
}

/**
 * Restricts unused browser hardware APIs via Permissions-Policy.
 */
export function permissionsPolicyMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  next();
}

/**
 * Prevents intermediaries or browsers from caching sensitive auth, profile, notification, or ACL payloads.
 */
export function noStoreSensitiveHeaders(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
}

/**
 * Guards JSON payloads iteratively against prototype-pollution own properties and deep-nesting DoS.
 */
export function inspectJsonPayloadSafety(payload: unknown, maxDepth = 40): void {
  if (!payload || typeof payload !== 'object') {
    return;
  }

  const stack: Array<{ value: unknown; depth: number }> = [{ value: payload, depth: 0 }];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current.depth > maxDepth) {
      throw new ValidationError(`Request payload exceeds maximum JSON nesting depth (${maxDepth})`);
    }
    if (!current.value || typeof current.value !== 'object') {
      continue;
    }

    if (Array.isArray(current.value)) {
      for (const item of current.value) {
        if (item && typeof item === 'object') {
          stack.push({ value: item, depth: current.depth + 1 });
        }
      }
      continue;
    }

    for (const key of Object.getOwnPropertyNames(current.value)) {
      if (FORBIDDEN_PROTO_KEYS.has(key)) {
        throw new ValidationError(`Forbidden property key "${key}" in request payload`);
      }
      const child = (current.value as Record<string, unknown>)[key];
      if (child && typeof child === 'object') {
        stack.push({ value: child, depth: current.depth + 1 });
      }
    }
  }
}

export function requireSafeJsonPayload(maxDepth = 40): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      inspectJsonPayloadSafety(req.body, maxDepth);
      next();
    } catch (error) {
      next(error);
    }
  };
}
