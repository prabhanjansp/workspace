import { BlockType } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  extractPlainTextFromNodes,
  prepareIncomingBlock,
  reconstructTiptapDocument,
} from '../../src/modules/blocks/blocks.mapper.js';
import type { TiptapNodeJson } from '../../src/modules/blocks/blocks.types.js';

describe('Blocks Mapper & Security Sanitizer', () => {
  it('maps all 16 supported Tiptap block node structures to BlockType enum values', () => {
    const samples: Array<[TiptapNodeJson, BlockType]> = [
      [{ type: 'paragraph', content: [{ type: 'text', text: 'Body' }] }, BlockType.PARAGRAPH],
      [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'H1' }] }, BlockType.HEADING_1],
      [{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'H2' }] }, BlockType.HEADING_2],
      [{ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'H3' }] }, BlockType.HEADING_3],
      [{ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] }, BlockType.BULLET_LIST],
      [{ type: 'orderedList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] }, BlockType.NUMBERED_LIST],
      [{ type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: true }, content: [{ type: 'paragraph' }] }] }, BlockType.CHECKLIST],
      [{ type: 'codeBlock', attrs: { language: 'ts' }, content: [{ type: 'text', text: 'const x = 1;' }] }, BlockType.CODE_BLOCK],
      [{ type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Quote' }] }] }, BlockType.QUOTE],
      [{ type: 'callout', attrs: { emoji: 'info', tone: 'info' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Note' }] }] }, BlockType.CALLOUT],
      [{ type: 'horizontalRule' }, BlockType.DIVIDER],
      [{ type: 'image', attrs: { src: 'https://example.com/diagram.png', alt: 'Arch', caption: 'V1' } }, BlockType.IMAGE],
      [{ type: 'linkCard', attrs: { url: 'https://example.com/docs', title: 'API Reference' } }, BlockType.LINK],
      [{ type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableHeader', content: [{ type: 'paragraph' }] }] }] }, BlockType.TABLE],
      [{ type: 'toggle', attrs: { title: 'Details', open: true }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Inside' }] }] }, BlockType.TOGGLE],
      [{ type: 'bookmark', attrs: { url: 'https://postgresql.org', title: 'PostgreSQL', description: 'Docs' } }, BlockType.BOOKMARK],
    ];

    expect(samples).toHaveLength(16);
    for (const [node, expectedType] of samples) {
      expect(prepareIncomingBlock(node).type).toBe(expectedType);
    }
  });

  it('rejects javascript: URLs, protocol-relative URLs, unsupported nodes, and H4 headings', () => {
    expect(() =>
      prepareIncomingBlock({
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Click',
            marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
          },
        ],
      }),
    ).toThrow(/http/i);

    expect(() =>
      prepareIncomingBlock({
        type: 'image',
        attrs: { src: '//attacker.test/xss.png' },
      }),
    ).toThrow(/Image block src/i);

    expect(() =>
      prepareIncomingBlock({
        type: 'bookmark',
        attrs: { url: 'data:text/html,<script>alert(1)</script>' },
      }),
    ).toThrow(/URL/i);

    expect(() =>
      prepareIncomingBlock({
        type: 'heading',
        attrs: { level: 4 },
      }),
    ).toThrow(/level/i);

    expect(() =>
      prepareIncomingBlock({
        type: 'rawHtml',
      }),
    ).toThrow(/Unsupported/i);
  });

  it('extracts normalized plainText and reconstructs empty or populated Tiptap documents', () => {
    const text = extractPlainTextFromNodes([
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Architecture' }] },
      { type: 'toggle', attrs: { title: 'Secret Notes' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Details here' }] }] },
      { type: 'bookmark', attrs: { title: 'Spec', description: 'Design doc', url: 'https://example.com' } },
    ]);

    expect(text).toBe('Architecture Secret Notes Details here Spec Design doc https://example.com');

    expect(reconstructTiptapDocument([])).toEqual({
      type: 'doc',
      content: [{ type: 'paragraph' }],
    });

    const reconstructed = reconstructTiptapDocument([
      { id: '11111111-1111-4111-8111-111111111111', content: { type: 'paragraph', content: [{ type: 'text', text: 'Hi' }] } },
    ]);
    expect(reconstructed.content[0]?.attrs?.blockId).toBe('11111111-1111-4111-8111-111111111111');
  });
});
