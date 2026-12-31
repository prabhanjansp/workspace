import type { SnippetPart } from './search.types.js';

export const HEADLINE_MARK_START = '[[WS_MARK]]';
export const HEADLINE_MARK_END = '[[/WS_MARK]]';

/**
 * Escapes LIKE/ILIKE metacharacters (`\`, `%`, `_`) so user queries are treated safely as literals.
 */
export function escapeSqlLikePattern(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

/**
 * Parses PostgreSQL `ts_headline` sentinel delimiters into structured safe React text runs.
 * Avoids emitting raw HTML so snippets cannot introduce XSS.
 */
export function parseHeadlineTokens(rawHeadline: string): SnippetPart[] {
  if (!rawHeadline) {
    return [];
  }

  const parts: SnippetPart[] = [];
  let cursor = 0;

  while (cursor < rawHeadline.length) {
    const startIdx = rawHeadline.indexOf(HEADLINE_MARK_START, cursor);
    if (startIdx === -1) {
      const tail = rawHeadline.slice(cursor);
      if (tail) parts.push({ text: tail, highlighted: false });
      break;
    }

    if (startIdx > cursor) {
      parts.push({ text: rawHeadline.slice(cursor, startIdx), highlighted: false });
    }

    const tokenStart = startIdx + HEADLINE_MARK_START.length;
    const endIdx = rawHeadline.indexOf(HEADLINE_MARK_END, tokenStart);
    if (endIdx === -1) {
      parts.push({ text: rawHeadline.slice(tokenStart), highlighted: false });
      break;
    }

    const highlightedText = rawHeadline.slice(tokenStart, endIdx);
    if (highlightedText) {
      parts.push({ text: highlightedText, highlighted: true });
    }
    cursor = endIdx + HEADLINE_MARK_END.length;
  }

  return parts;
}

/**
 * Builds bounded snippet highlight segments for database cell strings and workspace matches.
 */
export function buildFallbackSnippet(text: string, query: string, maxLen = 140): SnippetPart[] {
  const clean = text.trim();
  if (!clean) return [];

  const lowerText = clean.toLowerCase();
  const terms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  let matchIndex = -1;
  let matchLen = 0;

  const trimmedQuery = query.trim().toLowerCase();
  const fullIdx = trimmedQuery ? lowerText.indexOf(trimmedQuery) : -1;
  if (fullIdx !== -1) {
    matchIndex = fullIdx;
    matchLen = trimmedQuery.length;
  } else {
    for (const term of terms) {
      const idx = lowerText.indexOf(term);
      if (idx !== -1 && (matchIndex === -1 || idx < matchIndex)) {
        matchIndex = idx;
        matchLen = term.length;
      }
    }
  }

  if (matchIndex === -1) {
    const truncated = clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
    return [{ text: truncated, highlighted: false }];
  }

  const windowStart = Math.max(0, matchIndex - 36);
  const windowEnd = Math.min(clean.length, matchIndex + matchLen + 72);
  const parts: SnippetPart[] = [];

  if (windowStart > 0) {
    parts.push({ text: '…', highlighted: false });
  }
  if (matchIndex > windowStart) {
    parts.push({ text: clean.slice(windowStart, matchIndex), highlighted: false });
  }
  parts.push({ text: clean.slice(matchIndex, matchIndex + matchLen), highlighted: true });

  const afterIdx = matchIndex + matchLen;
  if (windowEnd > afterIdx) {
    parts.push({ text: clean.slice(afterIdx, windowEnd), highlighted: false });
  }
  if (windowEnd < clean.length) {
    parts.push({ text: '…', highlighted: false });
  }

  return parts;
}

/**
 * Computes deterministic relevance score for in-memory secondary matches (database rows/workspace).
 */
export function computeTextMatchScore(
  haystack: string,
  query: string,
  isPrimaryTitle = false,
): number {
  const lowerText = haystack.toLowerCase();
  const trimmed = query.trim().toLowerCase();
  if (!trimmed || !lowerText) return 0;

  let base = 0;
  if (lowerText === trimmed) {
    base = 1.0;
  } else if (lowerText.startsWith(trimmed)) {
    base = 0.78;
  } else if (lowerText.includes(trimmed)) {
    base = 0.55;
  } else {
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const matchedTokens = tokens.filter((t) => lowerText.includes(t));
    if (matchedTokens.length === 0) return 0;
    base = (matchedTokens.length / tokens.length) * 0.42;
  }

  return isPrimaryTitle ? Number((base * 1.25).toFixed(4)) : Number(base.toFixed(4));
}
