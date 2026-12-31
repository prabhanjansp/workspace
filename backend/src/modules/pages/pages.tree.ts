import type { PageBreadcrumbDto, PageSummaryDto, PageTreeNode } from './pages.types.js';

/**
 * Assembles a nested page tree in O(N) time from pre-sorted flat rows.
 * Any orphaned child (e.g., if parent is archived or missing) safely attaches at root.
 */
export function buildPageTree(flatPages: PageSummaryDto[]): PageTreeNode[] {
  const nodeMap = new Map<string, PageTreeNode>();
  const roots: PageTreeNode[] = [];

  for (const page of flatPages) {
    nodeMap.set(page.id, { ...page, children: [] });
  }

  for (const page of flatPages) {
    const node = nodeMap.get(page.id)!;
    if (page.parentId && nodeMap.has(page.parentId)) {
      nodeMap.get(page.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

/**
 * Returns true if setting targetParentId as the parent of pageId would form a cycle.
 */
export function wouldCreateCycle(
  pageId: string,
  targetParentId: string,
  parentMap: ReadonlyMap<string, string | null>,
): boolean {
  if (pageId === targetParentId) {
    return true;
  }

  const visited = new Set<string>([pageId]);
  let cursor: string | null | undefined = targetParentId;

  while (cursor) {
    if (visited.has(cursor)) {
      return true;
    }
    visited.add(cursor);
    cursor = parentMap.get(cursor);
  }

  return false;
}

/**
 * Collects rootPageId plus all recursive descendant IDs using an adjacency map.
 */
export function collectDescendantIds(
  rootPageId: string,
  pages: ReadonlyArray<{ id: string; parentId: string | null }>,
): string[] {
  const childrenByParent = new Map<string, string[]>();
  for (const p of pages) {
    if (!p.parentId) continue;
    const list = childrenByParent.get(p.parentId);
    if (list) {
      list.push(p.id);
    } else {
      childrenByParent.set(p.parentId, [p.id]);
    }
  }

  const result: string[] = [];
  const visited = new Set<string>();
  const queue: string[] = [rootPageId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    result.push(current);

    const children = childrenByParent.get(current);
    if (children) {
      for (const childId of children) {
        if (!visited.has(childId)) {
          queue.push(childId);
        }
      }
    }
  }

  return result;
}

/**
 * Builds ordered breadcrumbs from workspace root down to pageId.
 */
export function buildBreadcrumbs(
  pageId: string,
  pageMap: ReadonlyMap<string, { id: string; parentId: string | null; title: string; icon: string | null }>,
): PageBreadcrumbDto[] {
  const trail: PageBreadcrumbDto[] = [];
  const visited = new Set<string>();
  let cursorId: string | null = pageId;

  while (cursorId && !visited.has(cursorId)) {
    visited.add(cursorId);
    const node = pageMap.get(cursorId);
    if (!node) break;
    trail.push({ id: node.id, title: node.title, icon: node.icon });
    cursorId = node.parentId;
  }

  return trail.reverse();
}
