import { Extension } from '@tiptap/core';

const TOP_LEVEL_BLOCK_TYPES = [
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
];

/**
 * Preserves PostgreSQL block UUIDs (`attrs.blockId`) inside ProseMirror transactions
 * across all 16 supported block types without polluting DOM markup.
 */
export const BlockIdExtension = Extension.create({
  name: 'blockId',

  addGlobalAttributes() {
    return [
      {
        types: TOP_LEVEL_BLOCK_TYPES,
        attributes: {
          blockId: {
            default: null,
            rendered: false,
          },
        },
      },
    ];
  },
});
