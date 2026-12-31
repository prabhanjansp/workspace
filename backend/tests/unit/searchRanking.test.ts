import { describe, expect, it } from 'vitest';
import {
  buildFallbackSnippet,
  computeTextMatchScore,
  escapeSqlLikePattern,
  parseHeadlineTokens,
} from '../../src/modules/search/search.ranking.js';

describe('search.ranking helpers', () => {
  it('escapes SQL LIKE/ILIKE wildcards safely', () => {
    expect(escapeSqlLikePattern('100%_complete\\test')).toBe('100\\%\\_complete\\\\test');
  });

  it('parses sentinel ts_headline markers into safe highlighted text parts without HTML interpretation', () => {
    const raw =
      'Guide to [[WS_MARK]]optimistic[[/WS_MARK]] concurrency & <script>[[WS_MARK]]locking[[/WS_MARK]]</script>';
    expect(parseHeadlineTokens(raw)).toEqual([
      { text: 'Guide to ', highlighted: false },
      { text: 'optimistic', highlighted: true },
      { text: ' concurrency & <script>', highlighted: false },
      { text: 'locking', highlighted: true },
      { text: '</script>', highlighted: false },
    ]);
  });

  it('builds context window snippets around matched terms', () => {
    const longText =
      'In distributed document architectures, managing concurrent edits safely relies on optimistic versioning numbers across REST APIs.';
    const parts = buildFallbackSnippet(longText, 'optimistic');
    expect(parts.some((p) => p.highlighted && p.text === 'optimistic')).toBe(true);
    expect(parts.map((p) => p.text).join('')).toContain('optimistic versioning');
  });

  it('ranks primary title and exact prefix matches above generic substrings', () => {
    const exactPrimary = computeTextMatchScore('Sprint Roadmap', 'Sprint Roadmap', true);
    const prefixSecondary = computeTextMatchScore('Sprint Roadmap notes', 'Sprint', false);
    const multiToken = computeTextMatchScore('Roadmap Planning for Sprint 4', 'sprint plan', false);
    const miss = computeTextMatchScore('Billing Invoices', 'kanban', true);

    expect(exactPrimary).toBeGreaterThan(prefixSecondary);
    expect(prefixSecondary).toBeGreaterThan(multiToken);
    expect(miss).toBe(0);
  });
});
