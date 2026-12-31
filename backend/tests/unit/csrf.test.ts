import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { requireOriginCheck } from '../../src/middleware/csrf.js';
import { ForbiddenError } from '../../src/shared/errors/AppError.js';

function createMockReq(method: string, headers: Record<string, string> = {}): Request {
  return {
    method,
    header: (name: string) => headers[name.toLowerCase()],
  } as unknown as Request;
}

describe('requireOriginCheck CSRF middleware', () => {
  it('allows safe GET requests regardless of origin', () => {
    const next = vi.fn() as unknown as NextFunction;
    requireOriginCheck(
      createMockReq('GET', { origin: 'https://evil.example' }),
      {} as Response,
      next,
    );
    expect(next).toHaveBeenCalledWith();
  });

  it('allows mutating requests from configured CORS_ORIGIN', () => {
    const next = vi.fn() as unknown as NextFunction;
    requireOriginCheck(
      createMockReq('POST', { origin: 'http://localhost:5173' }),
      {} as Response,
      next,
    );
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects mutating requests from mismatched Origin or Referer', () => {
    const nextOrigin = vi.fn();
    requireOriginCheck(
      createMockReq('POST', { origin: 'https://evil.example' }),
      {} as Response,
      nextOrigin,
    );
    expect(nextOrigin.mock.calls[0]?.[0]).toBeInstanceOf(ForbiddenError);

    const nextReferer = vi.fn();
    requireOriginCheck(
      createMockReq('DELETE', { referer: 'https://evil.example/attack' }),
      {} as Response,
      nextReferer,
    );
    expect(nextReferer.mock.calls[0]?.[0]).toBeInstanceOf(ForbiddenError);
  });
});
