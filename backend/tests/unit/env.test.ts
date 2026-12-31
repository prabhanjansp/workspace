import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';

describe('loadEnv', () => {
  it('applies valid defaults when optional variables are omitted', () => {
    const parsed = loadEnv({
      NODE_ENV: 'test',
    });

    expect(parsed.NODE_ENV).toBe('test');
    expect(parsed.PORT).toBe(4000);
    expect(parsed.CORS_ORIGIN).toBe('http://localhost:5173');
    expect(parsed.SESSION_COOKIE_NAME).toBe('ws_session');
  });

  it('rejects short SESSION_SECRET values', () => {
    expect(() =>
      loadEnv({
        SESSION_SECRET: 'too-short',
      }),
    ).toThrow(/Invalid environment configuration/);
  });

  it('rejects invalid CORS_ORIGIN URLs', () => {
    expect(() =>
      loadEnv({
        CORS_ORIGIN: 'not-a-valid-url',
      }),
    ).toThrow(/Invalid environment configuration/);
  });
});
