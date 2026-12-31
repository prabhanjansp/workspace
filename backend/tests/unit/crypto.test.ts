import { describe, expect, it } from 'vitest';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../../src/shared/security/crypto.js';

describe('Security crypto utilities', () => {
  it('hashes passwords with Argon2id and unique salts', async () => {
    const hashA = await hashPassword('WorkspacePass123');
    const hashB = await hashPassword('WorkspacePass123');

    expect(hashA.startsWith('$argon2id$')).toBe(true);
    expect(hashA).not.toBe(hashB);
    await expect(verifyPassword(hashA, 'WorkspacePass123')).resolves.toBe(true);
    await expect(verifyPassword(hashA, 'WrongPass123')).resolves.toBe(false);
  });

  it('generates opaque 256-bit tokens and deterministic SHA-256 hashes', () => {
    const tokenA = generateOpaqueToken();
    const tokenB = generateOpaqueToken();

    expect(tokenA).toHaveLength(64);
    expect(tokenA).not.toBe(tokenB);

    const digest = hashToken(tokenA);
    expect(digest).toHaveLength(64);
    expect(digest).not.toBe(tokenA);
    expect(hashToken(tokenA)).toBe(digest);
  });
});
