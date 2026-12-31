import type { InvitationStatus, WorkspaceRole } from '@prisma/client';

export interface WorkspaceSettingsDto {
  defaultRole?: 'EDITOR' | 'VIEWER';
  description?: string;
}

export interface WorkspaceSummaryDto {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  ownerId: string;
  settings: WorkspaceSettingsDto;
  role: WorkspaceRole;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMemberDto {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role: WorkspaceRole;
  joinedAt: string;
}

export interface InvitationDto {
  id: string;
  workspaceId: string;
  email: string;
  role: WorkspaceRole;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
  inviter: {
    id: string;
    displayName: string;
    email: string;
  };
}

export function slugifyWorkspaceName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  return base.length >= 2 ? base : 'workspace';
}
