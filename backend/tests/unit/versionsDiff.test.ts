import { describe, expect, it } from 'vitest';
import { computeLineDiff, extractSnapshotLines } from '../../src/modules/collaboration/versions.diff.js';
import type { TiptapNodeJson } from '../../src/modules/blocks/blocks.types.js';

describe('versions.diff', () => {
  it('extracts normalized lines from Tiptap document snapshots', () => {
    const nodes: TiptapNodeJson[] = [
      {
        type: 'heading',
        attrs: { level: 1 },
        content: [{ type: 'text', text: 'Release Plan' }],
      },
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'Initial draft copy.' }],
      },
      {
        type: 'horizontalRule',
      },
    ];

    expect(extractSnapshotLines('Architecture Spec', nodes)).toEqual([
      '# Architecture Spec',
      'Release Plan',
      'Initial draft copy.',
      '---',
    ]);
  });

  it('computes accurate LCS line diffs between document revisions', () => {
    const before = ['# Spec v1', 'Keep this line', 'Old bullet item'];
    const after = ['# Spec v1', 'Keep this line', 'Updated bullet item', 'New follow-up'];

    const diff = computeLineDiff(before, after);
    expect(diff.stats).toEqual({
      added: 2,
      removed: 1,
      unchanged: 2,
    });
    expect(diff.hunks).toEqual([
      { kind: 'same', text: '# Spec v1' },
      { kind: 'same', text: 'Keep this line' },
      { kind: 'removed', text: 'Old bullet item' },
      { kind: 'added', text: 'Updated bullet item' },
      { kind: 'added', text: 'New follow-up' },
    ]);
  });
});
