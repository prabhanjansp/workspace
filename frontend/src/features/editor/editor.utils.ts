import type { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import type { BlockCommandItem, PaletteColorOption } from './editor.types';

export const TEXT_COLOR_OPTIONS: PaletteColorOption[] = [
  { label: 'Default', value: null, swatchClass: 'bg-ink' },
  { label: 'Blue', value: '#2563eb', swatchClass: 'bg-blue-600' },
  { label: 'Emerald', value: '#059669', swatchClass: 'bg-emerald-600' },
  { label: 'Amber', value: '#d97706', swatchClass: 'bg-amber-600' },
  { label: 'Rose', value: '#e11d48', swatchClass: 'bg-rose-600' },
  { label: 'Violet', value: '#7c3aed', swatchClass: 'bg-violet-600' },
];

export const HIGHLIGHT_COLOR_OPTIONS: PaletteColorOption[] = [
  { label: 'None', value: null, swatchClass: 'bg-transparent border border-line-strong' },
  { label: 'Yellow', value: '#fef08a', swatchClass: 'bg-yellow-200' },
  { label: 'Sky', value: '#bae6fd', swatchClass: 'bg-sky-200' },
  { label: 'Mint', value: '#bbf7d0', swatchClass: 'bg-green-200' },
  { label: 'Rose', value: '#fecdd3', swatchClass: 'bg-rose-200' },
  { label: 'Lavender', value: '#e9d5ff', swatchClass: 'bg-purple-200' },
];

/**
 * Validates URLs entered into links, images, and bookmarks to prevent javascript: or data: XSS.
 */
export function isSafeEditorUrl(raw: string, allowMailtoAndRelative = true): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (allowMailtoAndRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return true;
    return allowMailtoAndRelative && parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function focusTextblockForCommand(editor: Editor, range?: { from: number; to: number }) {
  const { selection } = editor.state;
  if (!range && selection instanceof NodeSelection) {
    const insertPos = selection.to;
    return editor
      .chain()
      .focus()
      .insertContentAt(insertPos, { type: 'paragraph' })
      .setTextSelection(insertPos + 1);
  }
  const chain = editor.chain().focus();
  if (range) chain.deleteRange(range);
  return chain;
}

export const BLOCK_COMMANDS: BlockCommandItem[] = [
  {
    id: 'paragraph',
    label: 'Text (Paragraph)',
    description: 'Start writing plain body text.',
    category: 'Basic',
    keywords: ['text', 'paragraph', 'p', 'plain'],
    execute: (editor, range) => {
      focusTextblockForCommand(editor, range).setParagraph().run();
    },
  },
  {
    id: 'heading1',
    label: 'Heading 1',
    description: 'Large top-level section title.',
    shortcut: '#',
    category: 'Basic',
    keywords: ['h1', 'heading 1', 'title', 'large'],
    execute: (editor, range) => {
      focusTextblockForCommand(editor, range).setHeading({ level: 1 }).run();
    },
  },
  {
    id: 'heading2',
    label: 'Heading 2',
    description: 'Medium subsection heading.',
    shortcut: '##',
    category: 'Basic',
    keywords: ['h2', 'heading 2', 'subtitle'],
    execute: (editor, range) => {
      focusTextblockForCommand(editor, range).setHeading({ level: 2 }).run();
    },
  },
  {
    id: 'heading3',
    label: 'Heading 3',
    description: 'Compact nested heading.',
    shortcut: '###',
    category: 'Basic',
    keywords: ['h3', 'heading 3', 'small heading'],
    execute: (editor, range) => {
      focusTextblockForCommand(editor, range).setHeading({ level: 3 }).run();
    },
  },
  {
    id: 'bulletList',
    label: 'Bullet List',
    description: 'Unordered list of items.',
    shortcut: '-',
    category: 'Lists & Code',
    keywords: ['bullet', 'list', 'ul', 'unordered'],
    execute: (editor, range) => {
      focusTextblockForCommand(editor, range).toggleBulletList().run();
    },
  },
  {
    id: 'orderedList',
    label: 'Numbered List',
    description: 'Sequential numbered list.',
    shortcut: '1.',
    category: 'Lists & Code',
    keywords: ['numbered', 'ordered', 'ol', 'steps'],
    execute: (editor, range) => {
      focusTextblockForCommand(editor, range).toggleOrderedList().run();
    },
  },
  {
    id: 'taskList',
    label: 'Checklist',
    description: 'Track to-do tasks with checkboxes.',
    shortcut: '[]',
    category: 'Lists & Code',
    keywords: ['checklist', 'todo', 'task', 'checkbox'],
    execute: (editor, range) => {
      focusTextblockForCommand(editor, range).toggleTaskList().run();
    },
  },
  {
    id: 'codeBlock',
    label: 'Code Block',
    description: 'Monospace fenced snippet block.',
    shortcut: '```',
    category: 'Lists & Code',
    keywords: ['code', 'snippet', 'pre', 'ts'],
    execute: (editor, range) => {
      focusTextblockForCommand(editor, range).toggleCodeBlock().run();
    },
  },
  {
    id: 'blockquote',
    label: 'Quote',
    description: 'Highlight an excerpt or citation.',
    shortcut: '>',
    category: 'Structured',
    keywords: ['quote', 'blockquote', 'citation'],
    execute: (editor, range) => {
      focusTextblockForCommand(editor, range).toggleBlockquote().run();
    },
  },
  {
    id: 'callout',
    label: 'Callout',
    description: 'Highlighted tip, warning, or status banner.',
    category: 'Structured',
    keywords: ['callout', 'notice', 'alert', 'tip', 'banner'],
    execute: (editor, range) => {
      const chain = editor.chain().focus();
      if (range) chain.deleteRange(range);
      chain
        .insertContent({
          type: 'callout',
          attrs: { emoji: 'info', tone: 'info' },
          content: [{ type: 'paragraph' }],
        })
        .run();
    },
  },
  {
    id: 'toggle',
    label: 'Toggle Block',
    description: 'Collapsible section with expandable notes.',
    category: 'Structured',
    keywords: ['toggle', 'collapse', 'accordion', 'details'],
    execute: (editor, range) => {
      const chain = editor.chain().focus();
      if (range) chain.deleteRange(range);
      chain
        .insertContent({
          type: 'toggle',
          attrs: { title: 'Toggle section', open: true },
          content: [{ type: 'paragraph' }],
        })
        .run();
    },
  },
  {
    id: 'horizontalRule',
    label: 'Divider',
    description: 'Visually divide document sections.',
    shortcut: '---',
    category: 'Structured',
    keywords: ['divider', 'hr', 'line', 'separator'],
    execute: (editor, range) => {
      const chain = editor.chain().focus();
      if (range) chain.deleteRange(range);
      chain.setHorizontalRule().run();
    },
  },
  {
    id: 'table',
    label: 'Table',
    description: 'Insert a 3x3 structured table with headers.',
    category: 'Structured',
    keywords: ['table', 'grid', 'rows', 'columns'],
    execute: (editor, range) => {
      const chain = editor.chain().focus();
      if (range) chain.deleteRange(range);
      chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
    },
  },
  {
    id: 'image',
    label: 'Image',
    description: 'Embed an image by safe URL with caption.',
    category: 'Media & Links',
    keywords: ['image', 'picture', 'photo', 'diagram'],
    execute: (editor, range) => {
      const chain = editor.chain().focus();
      if (range) chain.deleteRange(range);
      chain
        .insertContent({
          type: 'image',
          attrs: { src: '', alt: '', caption: '' },
        })
        .run();
    },
  },
  {
    id: 'linkCard',
    label: 'Link Card',
    description: 'Clean inline link bar for quick navigation.',
    category: 'Media & Links',
    keywords: ['link', 'url', 'reference'],
    execute: (editor, range) => {
      const chain = editor.chain().focus();
      if (range) chain.deleteRange(range);
      chain
        .insertContent({
          type: 'linkCard',
          attrs: { url: '', title: '' },
        })
        .run();
    },
  },
  {
    id: 'bookmark',
    label: 'Web Bookmark',
    description: 'Rich bookmark card with title, URL & description.',
    category: 'Media & Links',
    keywords: ['bookmark', 'embed', 'card', 'web'],
    execute: (editor, range) => {
      const chain = editor.chain().focus();
      if (range) chain.deleteRange(range);
      chain
        .insertContent({
          type: 'bookmark',
          attrs: { url: '', title: '', description: '' },
        })
        .run();
    },
  },
];

export function getActiveTopLevelBlockIndex(editor: Editor): number {
  const { $from } = editor.state.selection;
  if (editor.state.doc.childCount === 0) return -1;
  return Math.min($from.index(0), editor.state.doc.childCount - 1);
}

/**
 * Reorders a top-level block cleanly via a single atomic ProseMirror transaction,
 * preserving marks, attributes, and full Undo/Redo history.
 */
export function moveTopLevelBlock(editor: Editor, fromIndex: number, toIndex: number): boolean {
  const { state, view } = editor;
  const doc = state.doc;
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= doc.childCount ||
    toIndex >= doc.childCount ||
    fromIndex === toIndex
  ) {
    return false;
  }

  let fromPos = 0;
  for (let i = 0; i < fromIndex; i++) {
    fromPos += doc.child(i).nodeSize;
  }
  const movingNode = doc.child(fromIndex);

  const tr = state.tr.delete(fromPos, fromPos + movingNode.nodeSize);

  let insertPos = 0;
  for (let i = 0; i < toIndex; i++) {
    insertPos += tr.doc.child(i).nodeSize;
  }
  tr.insert(insertPos, movingNode);
  view.dispatch(tr.scrollIntoView());
  return true;
}

export function duplicateTopLevelBlock(editor: Editor, index: number): boolean {
  const { state, view } = editor;
  const doc = state.doc;
  if (index < 0 || index >= doc.childCount) return false;

  let pos = 0;
  for (let i = 0; i < index; i++) {
    pos += doc.child(i).nodeSize;
  }
  const target = doc.child(index);
  const cloned = target.type.create(
    { ...target.attrs, blockId: null },
    target.content,
    target.marks,
  );
  const tr = state.tr.insert(pos + target.nodeSize, cloned);
  view.dispatch(tr.scrollIntoView());
  return true;
}

export function deleteTopLevelBlock(editor: Editor, index: number): boolean {
  const { state, view } = editor;
  const doc = state.doc;
  if (index < 0 || index >= doc.childCount) return false;

  let pos = 0;
  for (let i = 0; i < index; i++) {
    pos += doc.child(i).nodeSize;
  }
  const target = doc.child(index);
  let tr = state.tr.delete(pos, pos + target.nodeSize);

  if (tr.doc.childCount === 0 && state.schema.nodes.paragraph) {
    tr = tr.insert(0, state.schema.nodes.paragraph.create());
  }
  view.dispatch(tr.scrollIntoView());
  return true;
}
