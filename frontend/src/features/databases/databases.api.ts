import { apiFetch } from '../../lib/api-client';

export type PropertyType =
  | 'TEXT'
  | 'NUMBER'
  | 'SELECT'
  | 'MULTI_SELECT'
  | 'DATE'
  | 'CHECKBOX'
  | 'URL'
  | 'PERSON'
  | 'STATUS';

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
  defaultView: 'table' | 'kanban' | string;
  viewConfig: Record<string, unknown>;
  propertyCount: number;
  rowCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DatabasePropertyDto {
  id: string;
  databaseId: string;
  name: string;
  type: PropertyType;
  options: DatabasePropertyOptions;
  sortOrder: number;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseRowDto {
  id: string;
  databaseId: string;
  createdById: string | null;
  sortOrder: number;
  isArchived: boolean;
  cells: Record<string, CellScalarValue>;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseDetailDto {
  database: {
    id: string;
    workspaceId: string;
    pageId: string | null;
    title: string;
    description: string | null;
    defaultView: 'table' | 'kanban' | string;
    viewConfig: Record<string, unknown>;
    createdAt: string;
    updatedAt: string;
  };
  properties: DatabasePropertyDto[];
  rows: DatabaseRowDto[];
  totalRows: number;
  filteredRows: number;
}

export interface DatabaseDetailQueryParams {
  q?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  filterPropertyId?: string;
  filterOperator?: 'eq' | 'neq' | 'contains' | 'is_empty' | 'is_not_empty';
  filterValue?: string;
}

export async function fetchWorkspaceDatabases(
  workspaceId: string,
): Promise<DatabaseSummaryDto[]> {
  const data = await apiFetch<{ databases?: DatabaseSummaryDto[] }>(
    `/workspaces/${workspaceId}/databases`,
  );
  return data?.databases ?? [];
}

export async function createWorkspaceDatabase(
  workspaceId: string,
  payload: {
    title: string;
    description?: string;
    defaultView?: 'table' | 'kanban';
  },
): Promise<DatabaseDetailDto> {
  return apiFetch<DatabaseDetailDto>(`/workspaces/${workspaceId}/databases`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchDatabaseDetail(
  databaseId: string,
  params?: DatabaseDetailQueryParams,
): Promise<DatabaseDetailDto> {
  const search = new URLSearchParams();
  if (params?.q?.trim()) search.set('q', params.q.trim());
  if (params?.sortBy) search.set('sortBy', params.sortBy);
  if (params?.sortOrder) search.set('sortOrder', params.sortOrder);
  if (params?.filterPropertyId) search.set('filterPropertyId', params.filterPropertyId);
  if (params?.filterOperator) search.set('filterOperator', params.filterOperator);
  if (params?.filterValue !== undefined && params.filterValue !== '') {
    search.set('filterValue', params.filterValue);
  }
  const qs = search.toString();
  return apiFetch<DatabaseDetailDto>(`/databases/${databaseId}${qs ? `?${qs}` : ''}`);
}

export async function updateDatabase(
  databaseId: string,
  payload: {
    title?: string;
    description?: string | null;
    defaultView?: 'table' | 'kanban';
    viewConfig?: Record<string, unknown>;
  },
): Promise<DatabaseSummaryDto> {
  const data = await apiFetch<{ database: DatabaseSummaryDto }>(`/databases/${databaseId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.database;
}

export async function deleteDatabase(databaseId: string): Promise<void> {
  await apiFetch<{ deletedDatabaseId: string }>(`/databases/${databaseId}`, {
    method: 'DELETE',
  });
}

export async function addDatabaseProperty(
  databaseId: string,
  payload: {
    name: string;
    type: PropertyType;
    options?: DatabasePropertyOptions;
  },
): Promise<DatabasePropertyDto> {
  const data = await apiFetch<{ property: DatabasePropertyDto }>(
    `/databases/${databaseId}/properties`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return data.property;
}

export async function deleteDatabaseProperty(propertyId: string): Promise<void> {
  await apiFetch<{ deletedPropertyId: string }>(`/database-properties/${propertyId}`, {
    method: 'DELETE',
  });
}

export async function addDatabaseRow(
  databaseId: string,
  payload: {
    cells?: Record<string, unknown>;
    sortOrder?: number;
  },
): Promise<DatabaseRowDto> {
  const data = await apiFetch<{ row: DatabaseRowDto }>(`/databases/${databaseId}/rows`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.row;
}

export async function updateDatabaseRow(
  rowId: string,
  payload: {
    cells?: Record<string, unknown>;
    sortOrder?: number;
    isArchived?: boolean;
  },
): Promise<DatabaseRowDto> {
  const data = await apiFetch<{ row: DatabaseRowDto }>(`/database-rows/${rowId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.row;
}

export async function deleteDatabaseRow(rowId: string): Promise<void> {
  await apiFetch<{ deletedRowId: string }>(`/database-rows/${rowId}`, {
    method: 'DELETE',
  });
}
