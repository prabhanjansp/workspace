import type { PropertyType } from '@prisma/client';

export type PropertyChoiceColor = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export interface PropertyChoiceOption {
  id: string;
  label: string;
  color: PropertyChoiceColor;
}

export interface DatabasePropertyOptions {
  choices?: PropertyChoiceOption[];
}

export type CellScalarValue = string | number | boolean | string[] | null;

export interface DatabaseSummaryDto {
  id: string;
  workspaceId: string;
  pageId: string | null;
  title: string;
  description: string | null;
  defaultView: string;
  viewConfig: Record<string, unknown>;
  propertyCount: number;
  rowCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DatabasePropertyDto {
  id: string;
  databaseId: string;
  name: string;
  type: PropertyType;
  options: DatabasePropertyOptions;
  sortOrder: number;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface DatabaseRowDto {
  id: string;
  databaseId: string;
  createdById: string | null;
  sortOrder: number;
  isArchived: boolean;
  cells: Record<string, CellScalarValue>;
  createdAt: Date;
  updatedAt: Date;
}

export interface DatabaseDetailDto {
  database: {
    id: string;
    workspaceId: string;
    pageId: string | null;
    title: string;
    description: string | null;
    defaultView: string;
    viewConfig: Record<string, unknown>;
    createdAt: Date;
    updatedAt: Date;
  };
  properties: DatabasePropertyDto[];
  rows: DatabaseRowDto[];
  totalRows: number;
  filteredRows: number;
}

export const DEFAULT_STATUS_CHOICES: PropertyChoiceOption[] = [
  { id: 'todo', label: 'To Do', color: 'neutral' },
  { id: 'in-progress', label: 'In Progress', color: 'accent' },
  { id: 'done', label: 'Done', color: 'success' },
];

export const DEFAULT_PRIORITY_CHOICES: PropertyChoiceOption[] = [
  { id: 'low', label: 'Low', color: 'neutral' },
  { id: 'medium', label: 'Medium', color: 'warning' },
  { id: 'high', label: 'High', color: 'danger' },
];

export interface DefaultPropertyTemplate {
  name: string;
  type: PropertyType;
  isPrimary: boolean;
  sortOrder: number;
  options: DatabasePropertyOptions;
}

export const DEFAULT_DATABASE_PROPERTIES: DefaultPropertyTemplate[] = [
  {
    name: 'Name',
    type: 'TEXT',
    isPrimary: true,
    sortOrder: 0,
    options: {},
  },
  {
    name: 'Status',
    type: 'STATUS',
    isPrimary: false,
    sortOrder: 1,
    options: { choices: DEFAULT_STATUS_CHOICES },
  },
  {
    name: 'Priority',
    type: 'SELECT',
    isPrimary: false,
    sortOrder: 2,
    options: { choices: DEFAULT_PRIORITY_CHOICES },
  },
  {
    name: 'Assignee',
    type: 'PERSON',
    isPrimary: false,
    sortOrder: 3,
    options: {},
  },
  {
    name: 'Due Date',
    type: 'DATE',
    isPrimary: false,
    sortOrder: 4,
    options: {},
  },
];
