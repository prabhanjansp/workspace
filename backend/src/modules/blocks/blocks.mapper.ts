import { BlockType, type Prisma } from '@prisma/client';
import { z } from 'zod';
import { ValidationError } from '../../shared/errors/AppError.js';
import type { TiptapDocumentJson, TiptapMarkJson, TiptapNodeJson } from './blocks.types.js';

const UUID_SCHEMA = z.string().uuid();
const MAX_TREE_DEPTH = 16;

export const ALLOWED_TOP_LEVEL_BLOCK_NODE_TYPES = new Set<string>([
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'taskList',
  'codeBlock',
  'blockquote',
  'callout',
  'horizontalRule',
  'image',
  'linkCard',
  'table',
  'toggle',
  'bookmark',
]);

const ALLOWED_CHILD_NODE_TYPES = new Set<string>([
  'text',
  'hardBreak',
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'codeBlock',
  'blockquote',
  'callout',
  'horizontalRule',
  'image',
  'linkCard',
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
  'toggle',
  'bookmark',
]);

const ALLOWED_MARK_TYPES = new Set<string>([
  'bold',
  'italic',
  'underline',
  'strike',
  'code',
  'link',
  'textStyle',
  'highlight',
]);

const ALLOWED_CALLOUT_TONES = new Set(['info', 'warning', 'success', 'note']);

/**
 * Validates URL attributes inside editor marks and media/card blocks to prevent
 * javascript: or data: HTML/script URI injection.
 */
export function isSafeEditorUrl(raw: unknown, allowMailtoAndRelative = true): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;

  if (allowMailtoAndRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return true;
    }
    return allowMailtoAndRelative && parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function mapTiptapNodeToBlockType(node: TiptapNodeJson): BlockType {
  switch (node.type) {
    case 'paragraph':
      return BlockType.PARAGRAPH;
    case 'heading': {
      const level = node.attrs?.level;
      if (level === 1) return BlockType.HEADING_1;
      if (level === 2) return BlockType.HEADING_2;
      if (level === 3) return BlockType.HEADING_3;
      throw new ValidationError('Heading level must be 1, 2, or 3');
    }
    case 'bulletList':
      return BlockType.BULLET_LIST;
    case 'orderedList':
      return BlockType.NUMBERED_LIST;
    case 'taskList':
      return BlockType.CHECKLIST;
    case 'codeBlock':
      return BlockType.CODE_BLOCK;
    case 'blockquote':
      return BlockType.QUOTE;
    case 'callout':
      return BlockType.CALLOUT;
    case 'horizontalRule':
      return BlockType.DIVIDER;
    case 'image':
      return BlockType.IMAGE;
    case 'linkCard':
      return BlockType.LINK;
    case 'table':
      return BlockType.TABLE;
    case 'toggle':
      return BlockType.TOGGLE;
    case 'bookmark':
      return BlockType.BOOKMARK;
    default:
      throw new ValidationError(`Unsupported block type: ${node.type}`);
  }
}

function sanitizeMarks(marks: TiptapMarkJson[] | undefined): TiptapMarkJson[] | undefined {
  if (!marks || marks.length === 0) return undefined;

  return marks.map((mark) => {
    if (!ALLOWED_MARK_TYPES.has(mark.type)) {
      throw new ValidationError(`Unsupported inline mark: ${mark.type}`);
    }

    if (mark.type === 'link') {
      const href = mark.attrs?.href;
      if (!isSafeEditorUrl(href, true)) {
        throw new ValidationError('Link marks must use http, https, mailto, or relative paths');
      }
      return {
        type: 'link',
        attrs: {
          href: href.trim(),
          target: '_blank',
          rel: 'noopener noreferrer nofollow',
        },
      };
    }

    return mark.attrs ? { type: mark.type, attrs: mark.attrs } : { type: mark.type };
  });
}

function sanitizeNodeAttrs(
  type: string,
  rawAttrs: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!rawAttrs) return undefined;
  const attrs: Record<string, unknown> = { ...rawAttrs };

  if (attrs.blockId !== undefined && attrs.blockId !== null) {
    const parsed = UUID_SCHEMA.safeParse(attrs.blockId);
    if (!parsed.success) {
      delete attrs.blockId;
    }
  }

  if (type === 'image') {
    const src = attrs.src;
    if (src !== undefined && src !== null && src !== '' && !isSafeEditorUrl(src, true)) {
      throw new ValidationError('Image block src must be an http, https, or relative path URL');
    }
  }

  if (type === 'linkCard' || type === 'bookmark') {
    const url = attrs.url;
    if (url !== undefined && url !== null && url !== '' && !isSafeEditorUrl(url, true)) {
      throw new ValidationError(`${type} URL must use http, https, or relative path`);
    }
  }

  if (type === 'callout') {
    const tone = typeof attrs.tone === 'string' && ALLOWED_CALLOUT_TONES.has(attrs.tone)
      ? attrs.tone
      : 'info';
    attrs.tone = tone;
  }

  if (type === 'toggle' && attrs.open !== undefined) {
    attrs.open = Boolean(attrs.open);
  }

  return Object.keys(attrs).length > 0 ? attrs : undefined;
}

function sanitizeNodeRecursive(node: TiptapNodeJson, depth: number): TiptapNodeJson {
  if (depth > MAX_TREE_DEPTH) {
    throw new ValidationError('Document nesting exceeds maximum allowed depth');
  }

  if (depth === 0) {
    if (!ALLOWED_TOP_LEVEL_BLOCK_NODE_TYPES.has(node.type)) {
      throw new ValidationError(`Unsupported top-level block type: ${node.type}`);
    }
  } else if (!ALLOWED_CHILD_NODE_TYPES.has(node.type)) {
    throw new ValidationError(`Unsupported nested node type: ${node.type}`);
  }

  const sanitized: TiptapNodeJson = { type: node.type };
  const attrs = sanitizeNodeAttrs(node.type, node.attrs);
  if (attrs) {
    sanitized.attrs = attrs;
  }

  if (node.text !== undefined) {
    sanitized.text = node.text;
  }

  const marks = sanitizeMarks(node.marks);
  if (marks) {
    sanitized.marks = marks;
  }

  if (node.content && node.content.length > 0) {
    sanitized.content = node.content.map((child) => sanitizeNodeRecursive(child, depth + 1));
  }

  return sanitized;
}

export interface MappedIncomingBlock {
  clientBlockId: string | null;
  type: BlockType;
  node: TiptapNodeJson;
}

/**
 * Validates a top-level Tiptap block node, maps its Prisma BlockType enum,
 * and returns any valid client-provided blockId for row preservation.
 */
export function prepareIncomingBlock(rawNode: TiptapNodeJson): MappedIncomingBlock {
  const sanitized = sanitizeNodeRecursive(rawNode, 0);
  const type = mapTiptapNodeToBlockType(sanitized);

  const rawId = sanitized.attrs?.blockId;
  const parsedId = typeof rawId === 'string' ? UUID_SCHEMA.safeParse(rawId) : null;
  const clientBlockId = parsedId?.success ? parsedId.data : null;

  return { clientBlockId, type, node: sanitized };
}

/**
 * Extracts normalized searchable plain text from ProseMirror/Tiptap AST nodes.
 * Stored in pages.plain_text so PostgreSQL triggers keep search_vector updated automatically.
 */
export function extractPlainTextFromNodes(nodes: TiptapNodeJson[]): string {
  const parts: string[] = [];

  const walk = (node: TiptapNodeJson): void => {
    if (typeof node.text === 'string' && node.text.trim()) {
      parts.push(node.text);
    }

    if (node.attrs) {
      if (node.type === 'toggle' && typeof node.attrs.title === 'string' && node.attrs.title.trim()) {
        parts.push(node.attrs.title.trim());
      }
      if (node.type === 'image') {
        if (typeof node.attrs.alt === 'string' && node.attrs.alt.trim()) {
          parts.push(node.attrs.alt.trim());
        }
        if (typeof node.attrs.caption === 'string' && node.attrs.caption.trim()) {
          parts.push(node.attrs.caption.trim());
        }
      }
      if (node.type === 'linkCard' || node.type === 'bookmark') {
        if (typeof node.attrs.title === 'string' && node.attrs.title.trim()) {
          parts.push(node.attrs.title.trim());
        }
        if (typeof node.attrs.description === 'string' && node.attrs.description.trim()) {
          parts.push(node.attrs.description.trim());
        }
        if (typeof node.attrs.url === 'string' && node.attrs.url.trim()) {
          parts.push(node.attrs.url.trim());
        }
      }
    }

    if (node.content) {
      for (const child of node.content) {
        walk(child);
      }
    }
  };

  for (const node of nodes) {
    walk(node);
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Reconstructs a valid Tiptap document JSON structure from persisted blocks.
 */
export function reconstructTiptapDocument(
  rows: ReadonlyArray<{ id: string; content: Prisma.JsonValue }>,
): TiptapDocumentJson {
  if (rows.length === 0) {
    return {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    };
  }

  const content: TiptapNodeJson[] = rows.map((row) => {
    const raw =
      row.content && typeof row.content === 'object' && !Array.isArray(row.content)
        ? (row.content as unknown as TiptapNodeJson)
        : ({ type: 'paragraph' } as TiptapNodeJson);

    return {
      ...raw,
      attrs: {
        ...(raw.attrs ?? {}),
        blockId: row.id,
      },
    };
  });

  return { type: 'doc', content };
}
