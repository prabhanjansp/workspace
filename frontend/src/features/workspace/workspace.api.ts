import { apiFetch } from '../../lib/api-client';

export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';

export interface WorkspaceSummaryDto {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  ownerId: string;
  settings: {
    defaultRole?: 'EDITOR' | 'VIEWER';
    description?: string;
  };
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
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';
  expiresAt: string;
  createdAt: string;
  inviter: {
    id: string;
    displayName: string;
    email: string;
  };
}

export async function fetchWorkspaces(): Promise<WorkspaceSummaryDto[]> {
  const data = await apiFetch<{ workspaces: WorkspaceSummaryDto[] }>('/workspaces');
  return data.workspaces;
}

export async function createWorkspace(payload: {
  name: string;
  slug?: string;
  icon?: string | null;
  description?: string;
}): Promise<WorkspaceSummaryDto> {
  const data = await apiFetch<{ workspace: WorkspaceSummaryDto }>('/workspaces', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.workspace;
}

export async function updateWorkspace(
  workspaceId: string,
  payload: {
    name?: string;
    icon?: string | null;
    settings?: { defaultRole?: 'EDITOR' | 'VIEWER'; description?: string };
  },
): Promise<WorkspaceSummaryDto> {
  const data = await apiFetch<{ workspace: WorkspaceSummaryDto }>(`/workspaces/${workspaceId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.workspace;
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  await apiFetch<{ deletedWorkspaceId: string }>(`/workspaces/${workspaceId}`, {
    method: 'DELETE',
  });
}

export async function fetchWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberDto[]> {
  const data = await apiFetch<{ members: WorkspaceMemberDto[] }>(
    `/workspaces/${workspaceId}/members`,
  );
  return data.members;
}

export async function updateWorkspaceMemberRole(
  workspaceId: string,
  memberId: string,
  role: WorkspaceRole,
): Promise<WorkspaceMemberDto> {
  const data = await apiFetch<{ member: WorkspaceMemberDto }>(
    `/workspaces/${workspaceId}/members/${memberId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    },
  );
  return data.member;
}

export async function removeWorkspaceMember(workspaceId: string, memberId: string): Promise<void> {
  await apiFetch<{ removedMemberId: string }>(
    `/workspaces/${workspaceId}/members/${memberId}`,
    {
      method: 'DELETE',
    },
  );
}

export async function fetchWorkspaceInvitations(workspaceId: string): Promise<InvitationDto[]> {
  const data = await apiFetch<{ invitations: InvitationDto[] }>(
    `/workspaces/${workspaceId}/invitations`,
  );
  return data.invitations;
}

export async function createWorkspaceInvitation(
  workspaceId: string,
  payload: { email: string; role: 'ADMIN' | 'EDITOR' | 'VIEWER' },
): Promise<InvitationDto> {
  const data = await apiFetch<{ invitation: InvitationDto }>(
    `/workspaces/${workspaceId}/invitations`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return data.invitation;
}

export async function revokeWorkspaceInvitation(
  workspaceId: string,
  invitationId: string,
): Promise<void> {
  await apiFetch<{ revokedInvitationId: string }>(
    `/workspaces/${workspaceId}/invitations/${invitationId}`,
    {
      method: 'DELETE',
    },
  );
}

export async function acceptWorkspaceInvitation(token: string): Promise<WorkspaceSummaryDto> {
  const data = await apiFetch<{ workspace: WorkspaceSummaryDto }>(`/invitations/${token}/accept`, {
    method: 'POST',
  });
  return data.workspace;
}
