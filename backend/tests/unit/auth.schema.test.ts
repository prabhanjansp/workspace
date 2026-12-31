import { describe, expect, it } from 'vitest';
import { registerSchema } from '../../src/modules/auth/auth.schema.js';
import { updateProfileSchema } from '../../src/modules/users/users.schema.js';

describe('Auth and Users Zod validation schemas', () => {
  it('validates strong registration payloads and rejects unknown fields', () => {
    const ok = registerSchema.safeParse({
      email: 'Ada@Example.com',
      password: 'Password123',
      displayName: 'Ada Lovelace',
    });
    expect(ok.success).toBe(true);

    const weak = registerSchema.safeParse({
      email: 'ada@example.com',
      password: 'onlyletters',
      displayName: 'Ada',
    });
    expect(weak.success).toBe(false);

    const massAssignment = registerSchema.safeParse({
      email: 'ada@example.com',
      password: 'Password123',
      displayName: 'Ada',
      role: 'OWNER',
    });
    expect(massAssignment.success).toBe(false);
  });

  it('rejects unsafe javascript: avatar URLs in profile updates', () => {
    const xss = updateProfileSchema.safeParse({
      avatarUrl: 'javascript:alert(1)',
    });
    expect(xss.success).toBe(false);

    const safe = updateProfileSchema.safeParse({
      displayName: 'Grace Hopper',
      themePreference: 'dark',
      avatarUrl: 'https://cdn.example.com/avatar.png',
    });
    expect(safe.success).toBe(true);
  });
});
