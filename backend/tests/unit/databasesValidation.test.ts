import { describe, expect, it } from 'vitest';
import type { DatabasePropertyDto, DatabaseRowDto } from '../../src/modules/databases/databases.types.js';
import {
  compareDatabaseRows,
  isSafeCellUrl,
  matchesPropertyFilter,
  matchesSearchQuery,
  validateAndNormalizeCellValue,
  type PropertyValidationDescriptor,
} from '../../src/modules/databases/databases.validation.js';
import { ValidationError } from '../../src/shared/errors/AppError.js';

const prop = (
  id: string,
  name: string,
  type: PropertyValidationDescriptor['type'],
  choices?: Array<{ id: string; label: string; color: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' }>,
): DatabasePropertyDto => ({
  id,
  databaseId: 'db-1',
  name,
  type,
  options: choices ? { choices } : {},
  sortOrder: 0,
  isPrimary: name === 'Name',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
});

describe('databases.validation', () => {
  it('validates all 9 PropertyType cell values strictly', () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const members = new Set([userId]);

    expect(
      validateAndNormalizeCellValue(prop('p1', 'Name', 'TEXT'), 'Ship roadmap'),
    ).toBe('Ship roadmap');
    expect(validateAndNormalizeCellValue(prop('p2', 'Points', 'NUMBER'), 8)).toBe(8);
    expect(
      validateAndNormalizeCellValue(prop('p3', 'Done', 'CHECKBOX'), true),
    ).toBe(true);
    expect(
      validateAndNormalizeCellValue(prop('p3', 'Done', 'CHECKBOX'), null),
    ).toBe(false);
    expect(
      validateAndNormalizeCellValue(prop('p4', 'Due', 'DATE'), '2026-06-15'),
    ).toBe('2026-06-15');
    expect(
      validateAndNormalizeCellValue(prop('p5', 'Spec', 'URL'), 'https://example.com/spec'),
    ).toBe('https://example.com/spec');
    expect(
      validateAndNormalizeCellValue(
        prop('p6', 'Priority', 'SELECT', [{ id: 'high', label: 'High', color: 'danger' }]),
        'high',
      ),
    ).toBe('high');
    expect(
      validateAndNormalizeCellValue(
        prop('p7', 'Status', 'STATUS', [{ id: 'done', label: 'Done', color: 'success' }]),
        'done',
      ),
    ).toBe('done');
    expect(
      validateAndNormalizeCellValue(
        prop('p8', 'Tags', 'MULTI_SELECT', [
          { id: 'api', label: 'API', color: 'accent' },
          { id: 'ui', label: 'UI', color: 'neutral' },
        ]),
        ['api', 'api', 'ui'],
      ),
    ).toEqual(['api', 'ui']);
    expect(
      validateAndNormalizeCellValue(prop('p9', 'Assignee', 'PERSON'), userId, members),
    ).toBe(userId);
  });

  it('rejects mismatched types, unsafe URLs, invalid choices, invalid dates, and non-members', () => {
    const validUser = '11111111-1111-4111-8111-111111111111';
    const outsider = '22222222-2222-4222-8222-222222222222';
    const members = new Set([validUser]);

    expect(() =>
      validateAndNormalizeCellValue(prop('p1', 'Points', 'NUMBER'), '42'),
    ).toThrow(ValidationError);
    expect(() =>
      validateAndNormalizeCellValue(prop('p1', 'Points', 'NUMBER'), Number.POSITIVE_INFINITY),
    ).toThrow(ValidationError);
    expect(() =>
      validateAndNormalizeCellValue(prop('p2', 'Due', 'DATE'), '2026-02-31'),
    ).toThrow(ValidationError);
    expect(() =>
      validateAndNormalizeCellValue(prop('p3', 'Link', 'URL'), 'javascript:alert(1)'),
    ).toThrow(ValidationError);
    expect(isSafeCellUrl('//evil.com')).toBe(false);
    expect(isSafeCellUrl('/workspace/123')).toBe(true);
    expect(() =>
      validateAndNormalizeCellValue(
        prop('p4', 'Status', 'STATUS', [{ id: 'todo', label: 'To Do', color: 'neutral' }]),
        'unknown-choice',
      ),
    ).toThrow(ValidationError);
    expect(() =>
      validateAndNormalizeCellValue(prop('p5', 'Owner', 'PERSON'), outsider, members),
    ).toThrow(ValidationError);
  });

  it('filters and sorts database rows accurately', () => {
    const titleProp = prop('p-title', 'Name', 'TEXT');
    const scoreProp = prop('p-score', 'Score', 'NUMBER');
    const statusProp = prop('p-status', 'Status', 'STATUS', [
      { id: 'todo', label: 'To Do', color: 'neutral' },
      { id: 'done', label: 'Done', color: 'success' },
    ]);

    const rows: DatabaseRowDto[] = [
      {
        id: 'r1',
        databaseId: 'db-1',
        createdById: null,
        sortOrder: 0,
        isArchived: false,
        cells: { 'p-title': 'Beta task', 'p-score': 10, 'p-status': 'todo' },
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
      },
      {
        id: 'r2',
        databaseId: 'db-1',
        createdById: null,
        sortOrder: 1,
        isArchived: false,
        cells: { 'p-title': 'Alpha launch', 'p-score': 50, 'p-status': 'done' },
        createdAt: new Date('2026-01-02T00:00:00Z'),
        updatedAt: new Date('2026-01-02T00:00:00Z'),
      },
      {
        id: 'r3',
        databaseId: 'db-1',
        createdById: null,
        sortOrder: 2,
        isArchived: false,
        cells: { 'p-title': 'Unscored note', 'p-score': null, 'p-status': null },
        createdAt: new Date('2026-01-03T00:00:00Z'),
        updatedAt: new Date('2026-01-03T00:00:00Z'),
      },
    ];

    expect(
      rows.filter((r) => matchesSearchQuery(r, [titleProp, scoreProp, statusProp], 'done')).map((r) => r.id),
    ).toEqual(['r2']);

    expect(
      rows.filter((r) => matchesPropertyFilter(r, statusProp, 'is_empty')).map((r) => r.id),
    ).toEqual(['r3']);

    expect(
      rows.filter((r) => matchesPropertyFilter(r, titleProp, 'contains', 'alpha')).map((r) => r.id),
    ).toEqual(['r2']);

    expect(
      [...rows].sort((a, b) => compareDatabaseRows(a, b, scoreProp.id, 'desc', scoreProp)).map((r) => r.id),
    ).toEqual(['r2', 'r1', 'r3']);
  });
});
