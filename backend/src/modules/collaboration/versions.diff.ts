import type { TiptapNodeJson } from '../blocks/blocks.types.js';

export interface DiffHunk {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

export interface LineDiffResult {
  stats: {
    added: number;
    removed: number;
    unchanged: number;
  };
  hunks: DiffHunk[];
}

function collectNodeLines(node: TiptapNodeJson, lines: string[]): void {
  if (typeof node.text === 'string') {
    lines.push(node.text);
    return;
  }

  if (Array.isArray(node.content) && node.content.length > 0) {
    if (
      node.type === 'paragraph' ||
      node.type === 'heading' ||
      node.type === 'blockquote' ||
      node.type === 'codeBlock' ||
      node.type === 'listItem' ||
      node.type === 'taskItem' ||
      node.type === 'callout' ||
      node.type === 'toggle'
    ) {
      const inner: string[] = [];
      for (const child of node.content) {
        collectNodeLines(child, inner);
      }
      const joined = inner.join('').trim();
      if (joined) {
        lines.push(joined);
      }
      return;
    }

    for (const child of node.content) {
      collectNodeLines(child, lines);
    }
  } else if (node.type === 'horizontalRule') {
    lines.push('---');
  }
}

/**
 * Extracts normalized readable text lines from a stored document snapshot for diff comparisons.
 */
export function extractSnapshotLines(title: string, nodes: TiptapNodeJson[]): string[] {
  const lines: string[] = [];
  if (title.trim()) {
    lines.push(`# ${title.trim()}`);
  }
  for (const node of nodes) {
    collectNodeLines(node, lines);
  }
  return lines;
}

/**
 * Computes an LCS line-level diff between two version snapshots without external diff deps.
 */
export function computeLineDiff(beforeLines: string[], afterLines: string[]): LineDiffResult {
  const m = beforeLines.length;
  const n = afterLines.length;

  // Guard pathological huge documents safely via bounded matrix
  if (m * n > 25_000) {
    const hunks: DiffHunk[] = [
      ...beforeLines.map((text) => ({ kind: 'removed' as const, text })),
      ...afterLines.map((text) => ({ kind: 'added' as const, text })),
    ];
    return {
      stats: { added: n, removed: m, unchanged: 0 },
      hunks,
    };
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array.from({ length: n + 1 }, () => 0),
  );

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (beforeLines[i] === afterLines[j]) {
        dp[i]![j] = (dp[i + 1]?.[j + 1] ?? 0) + 1;
      } else {
        dp[i]![j] = Math.max(dp[i + 1]?.[j] ?? 0, dp[i]?.[j + 1] ?? 0);
      }
    }
  }

  const hunks: DiffHunk[] = [];
  let added = 0;
  let removed = 0;
  let unchanged = 0;

  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (beforeLines[i] === afterLines[j]) {
      hunks.push({ kind: 'same', text: beforeLines[i]! });
      unchanged += 1;
      i += 1;
      j += 1;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      hunks.push({ kind: 'removed', text: beforeLines[i]! });
      removed += 1;
      i += 1;
    } else {
      hunks.push({ kind: 'added', text: afterLines[j]! });
      added += 1;
      j += 1;
    }
  }

  while (i < m) {
    hunks.push({ kind: 'removed', text: beforeLines[i]! });
    removed += 1;
    i += 1;
  }

  while (j < n) {
    hunks.push({ kind: 'added', text: afterLines[j]! });
    added += 1;
    j += 1;
  }

  return {
    stats: { added, removed, unchanged },
    hunks,
  };
}
