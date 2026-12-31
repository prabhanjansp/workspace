import type { PageVisibility } from '@prisma/client';
import type { BlockDto, TiptapDocumentJson } from '../blocks/blocks.types.js';

export interface PageSummaryDto {
  id: string;
  workspaceId: string;
  parentId: string | null;
  title: string;
  icon: string | null;
  coverUrl: string | null;
  visibility: PageVisibility;
  sortOrder: number;
  version: number;
  isArchived: boolean;
  archivedAt: string | null;
  isFavorite: boolean;
  lastVisitedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PageTreeNode extends PageSummaryDto {
  children: PageTreeNode[];
}

export interface PageBreadcrumbDto {
  id: string;
  title: string;
  icon: string | null;
}

export interface PageDetailDto extends PageSummaryDto {
  breadcrumbs: PageBreadcrumbDto[];
  children: PageSummaryDto[];
  blocks: BlockDto[];
  document: TiptapDocumentJson;
}

export interface WorkspacePagesPayload {
  tree: PageTreeNode[];
  favorites: PageSummaryDto[];
  recentVisited: PageSummaryDto[];
  recentModified: PageSummaryDto[];
}
