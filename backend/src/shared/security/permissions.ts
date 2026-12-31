import type { WorkspaceRole } from '@prisma/client';

export const ROLE_RANK: Record<WorkspaceRole, number> = {
  VIEWER: 1,
  EDITOR: 2,
  ADMIN: 3,
  OWNER: 4,
};

export function hasMinimumRole(actualRole: WorkspaceRole, minimumRole: WorkspaceRole): boolean {
  return ROLE_RANK[actualRole] >= ROLE_RANK[minimumRole];
}

export function canAssignRole(
  actorRole: WorkspaceRole,
  targetCurrentRole: WorkspaceRole,
  nextRole: WorkspaceRole,
): boolean {
  if (actorRole === 'OWNER') {
    return true;
  }
  if (actorRole === 'ADMIN') {
    return targetCurrentRole !== 'OWNER' && nextRole !== 'OWNER';
  }
  return false;
}

export function canRemoveMember(
  actorRole: WorkspaceRole,
  actorUserId: string,
  targetUserId: string,
  targetRole: WorkspaceRole,
): boolean {
  if (actorUserId === targetUserId) {
    return true;
  }
  if (actorRole === 'OWNER') {
    return true;
  }
  if (actorRole === 'ADMIN') {
    return targetRole !== 'OWNER';
  }
  return false;
}
