import { describe, expect, it } from 'vitest';
import {
  buildBreadcrumbs,
  buildPageTree,
  collectDescendantIds,
  wouldCreateCycle,
} from '../../src/modules/pages/pages.tree.js';
import type { PageSummaryDto } from '../../src/modules/pages/pages.types.js';

function makePage(id: string, parentId: string | null, title: string): PageSummaryDto {
  const now = new Date().toISOString();
  return {
    id,
    workspaceId: 'ws-1',
    parentId,
    title,
    icon: null,
    coverUrl: null,
    visibility: 'WORKSPACE',
    sortOrder: 1000,
    version: 1,
    isArchived: false,
    archivedAt: null,
    isFavorite: false,
    lastVisitedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

describe('Page tree algorithms', () => {
  it('assembles nested trees in O(N) and handles orphaned nodes safely', () => {
    const pages = [
      makePage('p1', null, 'Root'),
      makePage('p2', 'p1', 'Child'),
      makePage('p3', 'p2', 'Grandchild'),
      makePage('p4', 'missing-parent', 'Orphan'),
    ];

    const tree = buildPageTree(pages);
    expect(tree).toHaveLength(2);
    expect(tree[0]?.title).toBe('Root');
    expect(tree[0]?.children[0]?.title).toBe('Child');
    expect(tree[0]?.children[0]?.children[0]?.title).toBe('Grandchild');
    expect(tree[1]?.title).toBe('Orphan');
  });

  it('detects direct self-parent and indirect descendant cycles', () => {
    const parentMap = new Map<string, string | null>([
      ['p1', null],
      ['p2', 'p1'],
      ['p3', 'p2'],
      ['other', null],
    ]);

    expect(wouldCreateCycle('p1', 'p1', parentMap)).toBe(true);
    expect(wouldCreateCycle('p1', 'p2', parentMap)).toBe(true);
    expect(wouldCreateCycle('p1', 'p3', parentMap)).toBe(true);
    expect(wouldCreateCycle('p3', 'other', parentMap)).toBe(false);
    expect(wouldCreateCycle('p2', 'p1', parentMap)).toBe(false);
  });

  it('collects recursive descendants and ordered breadcrumbs', () => {
    const flat = [
      { id: 'p1', parentId: null, title: 'Root', icon: 'compass' },
      { id: 'p2', parentId: 'p1', title: 'Specs', icon: null },
      { id: 'p3', parentId: 'p2', title: 'Auth Spec', icon: 'lock' },
      { id: 'p4', parentId: null, title: 'Unrelated', icon: null },
    ];

    const descendants = collectDescendantIds('p1', flat);
    expect(descendants).toEqual(['p1', 'p2', 'p3']);

    const pageMap = new Map(flat.map((p) => [p.id, p]));
    expect(buildBreadcrumbs('p3', pageMap)).toEqual([
      { id: 'p1', title: 'Root', icon: 'compass' },
      { id: 'p2', title: 'Specs', icon: null },
      { id: 'p3', title: 'Auth Spec', icon: 'lock' },
    ]);
  });
});
