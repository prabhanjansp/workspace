import { describe, expect, it } from 'vitest';
import { slugifyWorkspaceName } from '../../src/modules/workspaces/workspaces.types.js';
import {
  canAssignRole,
  canRemoveMember,
  hasMinimumRole,
} from '../../src/shared/security/permissions.js';

describe('RBAC permissions & workspace helpers', () => {
  it('evaluates workspace role hierarchy correctly', () => {
    expect(hasMinimumRole('OWNER', 'VIEWER')).toBe(true);
    expect(hasMinimumRole('OWNER', 'OWNER')).toBe(true);
    expect(hasMinimumRole('ADMIN', 'EDITOR')).toBe(true);
    expect(hasMinimumRole('ADMIN', 'OWNER')).toBe(false);
    expect(hasMinimumRole('EDITOR', 'ADMIN')).toBe(false);
    expect(hasMinimumRole('VIEWER', 'EDITOR')).toBe(false);
  });

  it('enforces role assignment boundaries', () => {
    expect(canAssignRole('OWNER', 'EDITOR', 'OWNER')).toBe(true);
    expect(canAssignRole('ADMIN', 'EDITOR', 'ADMIN')).toBe(true);
    expect(canAssignRole('ADMIN', 'EDITOR', 'OWNER')).toBe(false);
    expect(canAssignRole('ADMIN', 'OWNER', 'VIEWER')).toBe(false);
    expect(canAssignRole('EDITOR', 'VIEWER', 'EDITOR')).toBe(false);
  });

  it('enforces removal rules while permitting self-leave', () => {
    expect(canRemoveMember('VIEWER', 'u1', 'u1', 'VIEWER')).toBe(true);
    expect(canRemoveMember('VIEWER', 'u1', 'u2', 'VIEWER')).toBe(false);
    expect(canRemoveMember('ADMIN', 'u1', 'u2', 'EDITOR')).toBe(true);
    expect(canRemoveMember('ADMIN', 'u1', 'u2', 'OWNER')).toBe(false);
    expect(canRemoveMember('OWNER', 'u1', 'u2', 'ADMIN')).toBe(true);
  });

  it('slugifies workspace names safely', () => {
    expect(slugifyWorkspaceName('Engineering HQ!!')).toBe('engineering-hq');
    expect(slugifyWorkspaceName('---')).toBe('workspace');
  });
});
