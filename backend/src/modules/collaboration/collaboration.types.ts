import type { NotificationType, PageVisibility, WorkspaceRole } from '@prisma/client';
import type { TiptapDocumentJson } from '../blocks/blocks.types.js';
import type { LineDiffResult } from './versions.diff.js';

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

export interface CommentAuthorDto {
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
  author: CommentAuthorDto | null;
  createdAt: string;
  updatedAt: string;
  replies: CommentDto[];
}

export interface PageVersionSummaryDto {
  id: string;
  pageId: string;
  versionNumber: number;
  title: string;
  blockCount: number;
  createdBy: CommentAuthorDto | null;
  createdAt: string;
}

export interface PageVersionDetailDto extends PageVersionSummaryDto {
  document: TiptapDocumentJson;
  plainText: string;
  diffFromCurrent: LineDiffResult;
}

export interface NotificationDto {
  id: string;
  workspaceId: string | null;
  type: NotificationType;
  title: string;
  body: string | null;
  linkPath: string | null;
  isRead: boolean;
  readAt: string | null;
  actor: CommentAuthorDto | null;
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
  actor: CommentAuthorDto | null;
  createdAt: string;
}
