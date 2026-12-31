import type { BlockType } from '@prisma/client';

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

export interface PageContentPayload {
  pageId: string;
  version: number;
  plainText: string;
  updatedAt: string;
  blocks: BlockDto[];
  document: TiptapDocumentJson;
}
