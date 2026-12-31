import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../../src/config/env.js';
import { buildPooledDatabaseUrl } from '../../src/config/prisma.js';
import { requireOriginCheck } from '../../src/middleware/csrf.js';
import { inspectJsonPayloadSafety } from '../../src/middleware/security.js';
import { MemoryCacheStore } from '../../src/shared/cache/cache.service.js';
import { ForbiddenError, ValidationError } from '../../src/shared/errors/AppError.js';

function createMockReq(method: string, headers: Record<string, string> = {}): Request {
  return {
    method,
    header: (name: string) => headers[name.toLowerCase()],
  } as unknown as Request;
}

describe('Phase 10 Security Hardening, Env, Pool & Cache Utilities (Unit)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('rejects development placeholder SESSION_SECRET in production mode', () => {
    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        SESSION_SECRET: 'dev-only-session-secret-change-in-production-32chars',
      }),
    ).toThrow(/SESSION_SECRET/);

    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        SESSION_SECRET: 'replace-with-at-least-32-character-random-production-secret',
      }),
    ).toThrow(/SESSION_SECRET/);

    const validProd = loadEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: '9c18a2f7f9e141f5b821d3110023c674ab90e1f4d987654321abcdef12345678',
    });
    expect(validProd.NODE_ENV).toBe('production');
  });

  it('attaches PostgreSQL connection_limit and pool_timeout without clobbering existing query params', () => {
    const basic = buildPooledDatabaseUrl('postgresql://user:pass@localhost:5432/ws', 25, 10);
    const parsed = new URL(basic);
    expect(parsed.searchParams.get('connection_limit')).toBe('25');
    expect(parsed.searchParams.get('pool_timeout')).toBe('10');

    const preserved = buildPooledDatabaseUrl(
      'postgresql://user:pass@localhost:5432/ws?sslmode=require&connection_limit=8',
      25,
      10,
    );
    const parsedPreserved = new URL(preserved);
    expect(parsedPreserved.searchParams.get('sslmode')).toBe('require');
    expect(parsedPreserved.searchParams.get('connection_limit')).toBe('8');
    expect(parsedPreserved.searchParams.get('pool_timeout')).toBe('10');
  });

  it('blocks prototype-pollution keys and deep JSON nesting bombs iteratively', () => {
    const malicious = JSON.parse('{"title":"ok","nested":{"__proto__":{"isAdmin":true}}}');
    expect(() => inspectJsonPayloadSafety(malicious, 40)).toThrow(ValidationError);

    let deep: Record<string, unknown> = { ok: true };
    for (let i = 0; i < 45; i += 1) {
      deep = { child: deep };
    }
    expect(() => inspectJsonPayloadSafety(deep, 40)).toThrow(ValidationError);

    expect(() => inspectJsonPayloadSafety({ doc: { type: 'doc', content: [{ type: 'paragraph' }] } }, 40)).not.toThrow();
  });

  it('rejects Sec-Fetch-Site: cross-site on mutating requests', () => {
    const next = vi.fn();
    requireOriginCheck(
      createMockReq('POST', {
        'sec-fetch-site': 'cross-site',
        origin: 'http://localhost:5173',
      }),
      {} as Response,
      next as unknown as NextFunction,
    );
    expect(next.mock.calls[0]?.[0]).toBeInstanceOf(ForbiddenError);
  });

  it('enforces TTL expiration, bounded LRU eviction, and prefix invalidation in MemoryCacheStore', async () => {
    vi.useFakeTimers();
    const cache = new MemoryCacheStore(2);

    await cache.set('ws:1:a', { count: 1 }, 5000);
    await cache.set('ws:1:b', { count: 2 }, 5000);

    // Touch 'ws:1:a' so 'ws:1:b' becomes LRU
    expect(await cache.get('ws:1:a')).toEqual({ count: 1 });
    await cache.set('ws:2:c', { count: 3 }, 5000);

    expect(await cache.get('ws:1:b')).toBeNull();
    expect(await cache.get('ws:1:a')).toEqual({ count: 1 });
    expect(await cache.get('ws:2:c')).toEqual({ count: 3 });

    vi.advanceTimersByTime(6000);
    expect(await cache.get('ws:1:a')).toBeNull();

    await cache.set('ws:9:u1', { tree: [] }, 5000);
    await cache.set('ws:9:u2', { tree: [] }, 5000);
    await cache.deleteByPrefix('ws:9:');
    expect(await cache.get('ws:9:u1')).toBeNull();
    expect(await cache.get('ws:9:u2')).toBeNull();
    expect(cache.getStats().evictions).toBe(1);
  });
});
