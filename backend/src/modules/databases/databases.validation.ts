import type { PropertyType } from '@prisma/client';
import { z } from 'zod';
import { ValidationError } from '../../shared/errors/AppError.js';
import type {
  CellScalarValue,
  DatabasePropertyDto,
  DatabasePropertyOptions,
  DatabaseRowDto,
  PropertyChoiceOption,
} from './databases.types.js';

const uuidSchema = z.string().uuid();
const ISO_DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Normalizes persisted JSON options into a strict PropertyOptions shape.
 */
export function parsePropertyOptions(raw: unknown): DatabasePropertyOptions {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }

  const candidate = raw as { choices?: unknown };
  if (!Array.isArray(candidate.choices)) {
    return {};
  }

  const choices: PropertyChoiceOption[] = [];
  for (const item of candidate.choices) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || typeof obj.label !== 'string') continue;
    const color =
      obj.color === 'accent' ||
      obj.color === 'success' ||
      obj.color === 'warning' ||
      obj.color === 'danger'
        ? obj.color
        : 'neutral';
    choices.push({ id: obj.id, label: obj.label, color });
  }

  return choices.length > 0 ? { choices } : {};
}

/**
 * Blocks unsafe schemes (javascript:, data:, vbscript:) while allowing http(s) and internal relative paths.
 */
export function isSafeCellUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export interface PropertyValidationDescriptor {
  id: string;
  name: string;
  type: PropertyType;
  options: DatabasePropertyOptions;
}

/**
 * Validates and normalizes an incoming cell payload against its column schema.
 * Rejects mismatched JSON types, unsafe URLs, unknown select choices, and non-member assignees.
 */
export function validateAndNormalizeCellValue(
  property: PropertyValidationDescriptor,
  rawValue: unknown,
  workspaceMemberIds?: ReadonlySet<string>,
): CellScalarValue {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return property.type === 'CHECKBOX' ? false : null;
  }

  switch (property.type) {
    case 'TEXT': {
      if (typeof rawValue !== 'string') {
        throw new ValidationError(`Property "${property.name}" expects a text value`);
      }
      if (rawValue.length > 5000) {
        throw new ValidationError(`Property "${property.name}" cannot exceed 5000 characters`);
      }
      return rawValue;
    }

    case 'NUMBER': {
      if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) {
        throw new ValidationError(`Property "${property.name}" expects a finite number`);
      }
      return rawValue;
    }

    case 'CHECKBOX': {
      if (typeof rawValue !== 'boolean') {
        throw new ValidationError(`Property "${property.name}" expects a boolean checkbox value`);
      }
      return rawValue;
    }

    case 'DATE': {
      if (typeof rawValue !== 'string' || rawValue.length > 64) {
        throw new ValidationError(`Property "${property.name}" expects an ISO date string`);
      }
      const trimmed = rawValue.trim();
      if (!ISO_DATE_ONLY_PATTERN.test(trimmed) && Number.isNaN(Date.parse(trimmed))) {
        throw new ValidationError(`Property "${property.name}" contains an invalid date value`);
      }
      if (ISO_DATE_ONLY_PATTERN.test(trimmed)) {
        const parsed = new Date(`${trimmed}T00:00:00.000Z`);
        if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
          throw new ValidationError(`Property "${property.name}" contains an invalid calendar date`);
        }
      }
      return trimmed;
    }

    case 'URL': {
      if (typeof rawValue !== 'string') {
        throw new ValidationError(`Property "${property.name}" expects a URL string`);
      }
      const trimmed = rawValue.trim();
      if (trimmed.length > 2048 || !isSafeCellUrl(trimmed)) {
        throw new ValidationError(
          `Property "${property.name}" must be an http(s) URL or safe relative path`,
        );
      }
      return trimmed;
    }

    case 'SELECT':
    case 'STATUS': {
      if (typeof rawValue !== 'string') {
        throw new ValidationError(`Property "${property.name}" expects a string option id`);
      }
      const trimmed = rawValue.trim();
      if (!trimmed || trimmed.length > 120) {
        throw new ValidationError(`Property "${property.name}" option id must be 1–120 chars`);
      }
      const choices = property.options.choices;
      if (choices && choices.length > 0 && !choices.some((c) => c.id === trimmed)) {
        throw new ValidationError(
          `Option "${trimmed}" is not configured for property "${property.name}"`,
        );
      }
      return trimmed;
    }

    case 'MULTI_SELECT': {
      if (!Array.isArray(rawValue)) {
        throw new ValidationError(`Property "${property.name}" expects an array of option ids`);
      }
      const choices = property.options.choices;
      const seen = new Set<string>();
      for (const item of rawValue) {
        if (typeof item !== 'string' || !item.trim() || item.trim().length > 120) {
          throw new ValidationError(
            `Property "${property.name}" entries must be valid option ids`,
          );
        }
        const trimmed = item.trim();
        if (choices && choices.length > 0 && !choices.some((c) => c.id === trimmed)) {
          throw new ValidationError(
            `Option "${trimmed}" is not configured for property "${property.name}"`,
          );
        }
        seen.add(trimmed);
      }
      if (seen.size > 50) {
        throw new ValidationError(`Property "${property.name}" cannot exceed 50 tags`);
      }
      return Array.from(seen);
    }

    case 'PERSON': {
      if (typeof rawValue !== 'string' || !uuidSchema.safeParse(rawValue).success) {
        throw new ValidationError(`Property "${property.name}" expects a valid user UUID`);
      }
      if (workspaceMemberIds && !workspaceMemberIds.has(rawValue)) {
        throw new ValidationError(
          `Assigned user for "${property.name}" must be a member of this workspace`,
        );
      }
      return rawValue;
    }
  }
}

/**
 * Coerces persisted Prisma JSON into a CellScalarValue safely for read responses.
 */
export function normalizeStoredCellValue(raw: unknown): CellScalarValue {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') {
    return raw;
  }
  if (Array.isArray(raw)) {
    return raw.filter((item): item is string => typeof item === 'string');
  }
  return null;
}

function cellValueToSearchableText(
  value: CellScalarValue,
  property: DatabasePropertyDto,
): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) {
    const labelMap = new Map((property.options.choices ?? []).map((c) => [c.id, c.label]));
    return value.map((id) => labelMap.get(id) ?? id).join(' ');
  }
  if (typeof value === 'string') {
    const choice = (property.options.choices ?? []).find((c) => c.id === value);
    return choice ? `${choice.id} ${choice.label}` : value;
  }
  return String(value);
}

/**
 * Evaluates full-row search query `q` across all cell values in a row.
 */
export function matchesSearchQuery(
  row: DatabaseRowDto,
  properties: DatabasePropertyDto[],
  query: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return properties.some((prop) => {
    const text = cellValueToSearchableText(row.cells[prop.id] ?? null, prop);
    return text.toLowerCase().includes(needle);
  });
}

function isCellEmpty(value: CellScalarValue): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * Evaluates a structured property filter operator against a row cell.
 */
export function matchesPropertyFilter(
  row: DatabaseRowDto,
  property: DatabasePropertyDto,
  operator: 'eq' | 'neq' | 'contains' | 'is_empty' | 'is_not_empty',
  filterValue?: string,
): boolean {
  const cellValue = row.cells[property.id] ?? null;

  if (operator === 'is_empty') {
    return isCellEmpty(cellValue);
  }
  if (operator === 'is_not_empty') {
    return !isCellEmpty(cellValue);
  }

  const target = (filterValue ?? '').trim().toLowerCase();
  if (!target) {
    return true;
  }

  if (operator === 'eq') {
    if (Array.isArray(cellValue)) {
      return cellValue.some((v) => v.toLowerCase() === target);
    }
    return cellValue !== null && String(cellValue).toLowerCase() === target;
  }

  if (operator === 'neq') {
    if (Array.isArray(cellValue)) {
      return !cellValue.some((v) => v.toLowerCase() === target);
    }
    return cellValue === null || String(cellValue).toLowerCase() !== target;
  }

  // contains
  const searchable = cellValueToSearchableText(cellValue, property).toLowerCase();
  return searchable.includes(target);
}

/**
 * Compares two rows by system field or typed property cell value while keeping empties sorted last on asc.
 */
export function compareDatabaseRows(
  a: DatabaseRowDto,
  b: DatabaseRowDto,
  sortBy: 'sortOrder' | 'createdAt' | 'updatedAt' | string,
  sortOrder: 'asc' | 'desc',
  sortProperty?: DatabasePropertyDto,
): number {
  const direction = sortOrder === 'desc' ? -1 : 1;

  if (!sortProperty) {
    if (sortBy === 'createdAt') {
      return (a.createdAt.getTime() - b.createdAt.getTime()) * direction;
    }
    if (sortBy === 'updatedAt') {
      return (a.updatedAt.getTime() - b.updatedAt.getTime()) * direction;
    }
    return (a.sortOrder - b.sortOrder) * direction || a.createdAt.getTime() - b.createdAt.getTime();
  }

  const av = a.cells[sortProperty.id] ?? null;
  const bv = b.cells[sortProperty.id] ?? null;
  const aEmpty = isCellEmpty(av);
  const bEmpty = isCellEmpty(bv);

  if (aEmpty && bEmpty) return a.sortOrder - b.sortOrder;
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  if (sortProperty.type === 'NUMBER' && typeof av === 'number' && typeof bv === 'number') {
    return (av - bv) * direction;
  }

  if (sortProperty.type === 'CHECKBOX') {
    return ((av === true ? 1 : 0) - (bv === true ? 1 : 0)) * direction;
  }

  const aText = cellValueToSearchableText(av, sortProperty);
  const bText = cellValueToSearchableText(bv, sortProperty);
  return aText.localeCompare(bText) * direction;
}
