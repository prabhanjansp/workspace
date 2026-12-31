import { apiFetch } from '../../lib/api-client';

export interface PageSummaryDto {
  id: string;
  workspaceId: string;
  parentId: string | null;
  title: string;
  icon: string | null;
  coverUrl: string | null;
  visibility: 'WORKSPACE' | 'RESTRICTED' | 'PUBLIC_READ';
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

export interface TiptapMarkJson {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TiptapNodeJson {
  type: string;
  attrs?: Record<string, unknown>;
  text?: string;
  marks?: TiptapMarkJson[];
  content?: TiptapNodeJson[];
}

export interface TiptapDocumentJson {
  type: 'doc';
  content: TiptapNodeJson[];
}

export type BlockType =
  | 'PARAGRAPH'
  | 'HEADING_1'
  | 'HEADING_2'
  | 'HEADING_3'
  | 'BULLET_LIST'
  | 'NUMBERED_LIST'
  | 'CHECKLIST'
  | 'CODE_BLOCK'
  | 'QUOTE'
  | 'CALLOUT'
  | 'DIVIDER'
  | 'IMAGE'
  | 'LINK'
  | 'TABLE'
  | 'TOGGLE'
  | 'BOOKMARK';

export interface BlockDto {
  id: string;
  pageId: string;
  parentBlockId: string | null;
  type: BlockType;
  content: TiptapNodeJson;
  sortOrder: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface PageDetailDto extends PageSummaryDto {
  breadcrumbs: PageBreadcrumbDto[];
  children: PageSummaryDto[];
  blocks?: BlockDto[];
  document?: TiptapDocumentJson;
}

export interface PageContentPayload {
  pageId: string;
  version: number;
  plainText: string;
  updatedAt: string;
  blocks: BlockDto[];
  document: TiptapDocumentJson;
}

export interface WorkspacePagesPayload {
  tree: PageTreeNode[];
  favorites: PageSummaryDto[];
  recentVisited: PageSummaryDto[];
  recentModified: PageSummaryDto[];
}

export async function fetchWorkspacePages(workspaceId: string): Promise<WorkspacePagesPayload> {
  return apiFetch<WorkspacePagesPayload>(`/workspaces/${workspaceId}/pages`);
}

export async function fetchArchivedPages(workspaceId: string): Promise<PageSummaryDto[]> {
  const data = await apiFetch<{ archived: PageSummaryDto[] }>(
    `/workspaces/${workspaceId}/pages?archived=true`,
  );
  return data.archived;
}

export async function createPage(
  workspaceId: string,
  payload: { title?: string; parentId?: string | null; icon?: string | null; coverUrl?: string | null },
): Promise<PageSummaryDto> {
  const data = await apiFetch<{ page: PageSummaryDto }>(`/workspaces/${workspaceId}/pages`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.page;
}

export async function fetchPageDetail(pageId: string): Promise<PageDetailDto> {
  const data = await apiFetch<{ page: PageDetailDto }>(`/pages/${pageId}`);
  return data.page;
}

export async function updatePage(
  pageId: string,
  payload: {
    title?: string;
    icon?: string | null;
    coverUrl?: string | null;
    parentId?: string | null;
    sortOrder?: number;
  },
): Promise<PageSummaryDto> {
  const data = await apiFetch<{ page: PageSummaryDto }>(`/pages/${pageId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.page;
}

export async function archivePage(pageId: string): Promise<void> {
  await apiFetch<{ archivedPageId: string }>(`/pages/${pageId}/archive`, {
    method: 'POST',
  });
}

export async function restorePage(pageId: string): Promise<PageSummaryDto> {
  const data = await apiFetch<{ page: PageSummaryDto }>(`/pages/${pageId}/restore`, {
    method: 'POST',
  });
  return data.page;
}

export async function deletePagePermanently(pageId: string): Promise<void> {
  await apiFetch<{ deletedPageId: string }>(`/pages/${pageId}`, {
    method: 'DELETE',
  });
}

export async function togglePageFavorite(pageId: string): Promise<{ isFavorite: boolean }> {
  return apiFetch<{ isFavorite: boolean }>(`/pages/${pageId}/favorite`, {
    method: 'POST',
  });
}

export async function syncPageContent(
  pageId: string,
  payload: { expectedVersion?: number; document: TiptapDocumentJson },
  options?: { signal?: AbortSignal },
): Promise<PageContentPayload> {
  return apiFetch<PageContentPayload>(`/pages/${pageId}/content`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    signal: options?.signal,
  });
}
