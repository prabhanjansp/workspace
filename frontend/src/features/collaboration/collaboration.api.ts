import { apiFetch } from '../../lib/api-client';
import type { TiptapDocumentJson } from '../pages/pages.api';
import type { WorkspaceRole } from '../workspace/workspace.api';

export type PageVisibility = 'WORKSPACE' | 'RESTRICTED' | 'PUBLIC_READ';

export interface PagePermissionDto {
  id: string;
  pageId: string;
  userId: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role: WorkspaceRole;
  createdAt: string;
}

export interface PageShareStateDto {
  pageId: string;
  workspaceId: string;
  visibility: PageVisibility;
  publicPath: string;
  permissions: PagePermissionDto[];
}

export interface PublicPageDto {
  id: string;
  title: string;
  icon: string | null;
  coverUrl: string | null;
  updatedAt: string;
  document: TiptapDocumentJson;
}

export interface CollaborationActorDto {
  id: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface CommentDto {
  id: string;
  pageId: string;
  blockId: string | null;
  parentCommentId: string | null;
  body: string;
  isResolved: boolean;
  author: CollaborationActorDto | null;
  createdAt: string;
  updatedAt: string;
  replies: CommentDto[];
}

export interface DiffHunk {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

export interface PageVersionSummaryDto {
  id: string;
  pageId: string;
  versionNumber: number;
  title: string;
  blockCount: number;
  createdBy: CollaborationActorDto | null;
  createdAt: string;
}

export interface PageVersionDetailDto extends PageVersionSummaryDto {
  document: TiptapDocumentJson;
  plainText: string;
  diffFromCurrent: {
    stats: { added: number; removed: number; unchanged: number };
    hunks: DiffHunk[];
  };
}

export interface NotificationDto {
  id: string;
  workspaceId: string | null;
  type: 'MENTION' | 'COMMENT' | 'INVITATION' | 'ROLE_CHANGE' | 'PAGE_SHARED';
  title: string;
  body: string | null;
  linkPath: string | null;
  isRead: boolean;
  readAt: string | null;
  actor: CollaborationActorDto | null;
  createdAt: string;
}

export interface NotificationsResponseDto {
  notifications: NotificationDto[];
  unreadCount: number;
}

export interface ActivityLogDto {
  id: string;
  workspaceId: string;
  pageId: string | null;
  pageTitle: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  actor: CollaborationActorDto | null;
  createdAt: string;
}

export async function fetchPageShareState(pageId: string): Promise<PageShareStateDto> {
  const data = await apiFetch<{ share: PageShareStateDto }>(`/pages/${pageId}/share`);
  return data.share;
}

export async function updatePageVisibility(
  pageId: string,
  visibility: PageVisibility,
): Promise<PageShareStateDto> {
  const data = await apiFetch<{ share: PageShareStateDto }>(`/pages/${pageId}/share`, {
    method: 'PATCH',
    body: JSON.stringify({ visibility }),
  });
  return data.share;
}

export async function upsertPageShareMember(
  pageId: string,
  payload: { userId: string; role: 'VIEWER' | 'EDITOR' | 'ADMIN' },
): Promise<PageShareStateDto> {
  const data = await apiFetch<{ share: PageShareStateDto }>(`/pages/${pageId}/share/members`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.share;
}

export async function removePageShareMember(
  pageId: string,
  userId: string,
): Promise<PageShareStateDto> {
  const data = await apiFetch<{ share: PageShareStateDto }>(
    `/pages/${pageId}/share/members/${userId}`,
    {
      method: 'DELETE',
    },
  );
  return data.share;
}

export async function fetchPublicPage(pageId: string): Promise<PublicPageDto> {
  const data = await apiFetch<{ page: PublicPageDto }>(`/public/pages/${pageId}`);
  return data.page;
}

export async function fetchPageComments(pageId: string): Promise<CommentDto[]> {
  const data = await apiFetch<{ comments: CommentDto[] }>(`/pages/${pageId}/comments`);
  return data.comments;
}

export async function createPageComment(
  pageId: string,
  payload: { body: string; parentCommentId?: string | null },
): Promise<CommentDto> {
  const data = await apiFetch<{ comment: CommentDto }>(`/pages/${pageId}/comments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.comment;
}

export async function updateComment(
  commentId: string,
  payload: { body?: string; isResolved?: boolean },
): Promise<CommentDto> {
  const data = await apiFetch<{ comment: CommentDto }>(`/comments/${commentId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.comment;
}

export async function deleteComment(commentId: string): Promise<void> {
  await apiFetch(`/comments/${commentId}`, { method: 'DELETE' });
}

export async function fetchPageVersions(pageId: string): Promise<PageVersionSummaryDto[]> {
  const data = await apiFetch<{ versions: PageVersionSummaryDto[] }>(`/pages/${pageId}/versions`);
  return data.versions;
}

export async function savePageSnapshot(pageId: string): Promise<PageVersionSummaryDto> {
  const data = await apiFetch<{ version: PageVersionSummaryDto }>(`/pages/${pageId}/versions`, {
    method: 'POST',
  });
  return data.version;
}

export async function fetchPageVersionDetail(
  pageId: string,
  versionId: string,
): Promise<PageVersionDetailDto> {
  const data = await apiFetch<{ version: PageVersionDetailDto }>(
    `/pages/${pageId}/versions/${versionId}`,
  );
  return data.version;
}

export async function restorePageVersion(
  pageId: string,
  versionId: string,
): Promise<{ pageId: string; version: number; title: string; document: TiptapDocumentJson }> {
  return apiFetch(`/pages/${pageId}/versions/${versionId}/restore`, {
    method: 'POST',
  });
}

export async function fetchNotifications(
  unreadOnly = false,
): Promise<NotificationsResponseDto> {
  const qs = unreadOnly ? '?unreadOnly=true' : '';
  const data = await apiFetch<NotificationsResponseDto | undefined>(`/notifications${qs}`);
  return data ?? { notifications: [], unreadCount: 0 };
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await apiFetch(`/notifications/${notificationId}/read`, { method: 'PATCH' });
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiFetch('/notifications/read-all', { method: 'POST' });
}

export async function fetchWorkspaceActivity(workspaceId: string): Promise<ActivityLogDto[]> {
  const data = await apiFetch<{ activity?: ActivityLogDto[] }>(
    `/workspaces/${workspaceId}/activity`,
  );
  return data?.activity ?? [];
}
