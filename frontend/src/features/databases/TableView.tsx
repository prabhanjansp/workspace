import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import type { WorkspaceMemberDto } from '../workspace/workspace.api';
import {
  type CellScalarValue,
  type DatabasePropertyDto,
  type DatabasePropertyOptions,
  type DatabaseRowDto,
  type PropertyChoiceColor,
  type PropertyType,
} from './databases.api';
import { PropertyCellEditor } from './PropertyCellEditor';

interface TableViewProps {
  properties: DatabasePropertyDto[];
  rows: DatabaseRowDto[];
  members: WorkspaceMemberDto[];
  canEdit: boolean;
  sortBy?: string;
  sortOrder: 'asc' | 'desc';
  onSortChange: (propertyId: string) => void;
  onCellChange: (rowId: string, propertyId: string, value: CellScalarValue) => void;
  onAddRow: () => void;
  onDeleteRow: (rowId: string) => void;
  onAddProperty: (payload: {
    name: string;
    type: PropertyType;
    options?: DatabasePropertyOptions;
  }) => Promise<void>;
  onDeleteProperty: (propertyId: string) => void;
  addingRow?: boolean;
}

const PROPERTY_TYPE_OPTIONS: Array<{ value: PropertyType; label: string }> = [
  { value: 'TEXT', label: 'Text' },
  { value: 'NUMBER', label: 'Number' },
  { value: 'SELECT', label: 'Select' },
  { value: 'MULTI_SELECT', label: 'Multi-select' },
  { value: 'STATUS', label: 'Status' },
  { value: 'DATE', label: 'Date' },
  { value: 'CHECKBOX', label: 'Checkbox' },
  { value: 'URL', label: 'URL' },
  { value: 'PERSON', label: 'Person' },
];

const CHOICE_COLORS: PropertyChoiceColor[] = ['neutral', 'accent', 'success', 'warning', 'danger'];

export function TableView({
  properties,
  rows,
  members,
  canEdit,
  sortBy,
  sortOrder,
  onSortChange,
  onCellChange,
  onAddRow,
  onDeleteRow,
  onAddProperty,
  onDeleteProperty,
  addingRow = false,
}: TableViewProps) {
  const [showAddColumn, setShowAddColumn] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColType, setNewColType] = useState<PropertyType>('TEXT');
  const [newColChoices, setNewColChoices] = useState('');
  const [colSubmitting, setColSubmitting] = useState(false);
  const [colError, setColError] = useState<string | null>(null);

  const needsChoices =
    newColType === 'SELECT' || newColType === 'MULTI_SELECT' || newColType === 'STATUS';

  const handleAddColumnSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newColName.trim();
    if (!trimmed) {
      setColError('Property name is required');
      return;
    }

    let options: DatabasePropertyOptions | undefined;
    if (needsChoices) {
      const labels = newColChoices
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (labels.length > 0) {
        options = {
          choices: labels.map((label, idx) => ({
            id:
              label
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+|-+$/g, '') || `opt-${idx}`,
            label,
            color: CHOICE_COLORS[idx % CHOICE_COLORS.length]!,
          })),
        };
      }
    }

    setColSubmitting(true);
    setColError(null);
    try {
      await onAddProperty({ name: trimmed, type: newColType, options });
      setNewColName('');
      setNewColChoices('');
      setNewColType('TEXT');
      setShowAddColumn(false);
    } catch (err) {
      setColError(err instanceof Error ? err.message : 'Could not add property');
    } finally {
      setColSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-line-subtle bg-canvas shadow-xs">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line-subtle bg-surface-elevated">
              {properties.map((prop) => {
                const isSorted = sortBy === prop.id;
                return (
                  <th
                    key={prop.id}
                    scope="col"
                    className="min-w-[155px] border-r border-line-subtle px-3 py-2.5 text-xs font-semibold text-ink-secondary last:border-r-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSortChange(prop.id)}
                        className="inline-flex items-center gap-1.5 text-left text-ink hover:text-accent"
                        title={`Sort by ${prop.name}`}
                      >
                        <span className="truncate">{prop.name}</span>
                        <Badge variant="neutral" className="text-[10px] font-normal uppercase">
                          {prop.type.replace('_', ' ')}
                        </Badge>
                        {isSorted &&
                          (sortOrder === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-accent" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-accent" />
                          ))}
                      </button>

                      {canEdit && !prop.isPrimary && (
                        <button
                          type="button"
                          aria-label={`Delete column ${prop.name}`}
                          onClick={() => onDeleteProperty(prop.id)}
                          className="rounded p-0.5 text-ink-tertiary hover:bg-surface-hover hover:text-status-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </th>
                );
              })}

              {canEdit && (
                <th scope="col" className="w-[140px] px-3 py-2 text-xs font-medium text-ink-tertiary">
                  <button
                    type="button"
                    onClick={() => setShowAddColumn((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Property
                  </button>
                </th>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-line-subtle">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={properties.length + (canEdit ? 1 : 0)}
                  className="px-4 py-8 text-center text-sm text-ink-tertiary"
                >
                  No matching rows yet.{canEdit ? ' Add a row below to get started.' : ''}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="group transition-colors hover:bg-surface-elevated/60">
                  {properties.map((prop) => (
                    <td
                      key={prop.id}
                      className="border-r border-line-subtle px-2.5 py-1.5 align-middle last:border-r-0"
                    >
                      <PropertyCellEditor
                        property={prop}
                        rowId={row.id}
                        value={row.cells[prop.id] ?? null}
                        canEdit={canEdit}
                        members={members}
                        onSave={(nextVal) => onCellChange(row.id, prop.id, nextVal)}
                      />
                    </td>
                  ))}

                  {canEdit && (
                    <td className="px-3 py-1.5 text-right align-middle">
                      <button
                        type="button"
                        aria-label={`Delete row ${row.id}`}
                        onClick={() => onDeleteRow(row.id)}
                        className="rounded p-1 text-ink-tertiary hover:bg-surface-hover hover:text-status-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {canEdit && showAddColumn && (
        <form
          onSubmit={(e) => void handleAddColumnSubmit(e)}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-line-subtle bg-surface-elevated p-4"
        >
          <div className="min-w-[180px] flex-1">
            <label
              htmlFor="new-property-name"
              className="mb-1 block text-xs font-medium text-ink-secondary"
            >
              Property name
            </label>
            <input
              id="new-property-name"
              type="text"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="e.g. Story Points, Tags, Spec URL"
              className="w-full rounded-md border border-line-subtle bg-canvas px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>

          <div className="w-[160px]">
            <label
              htmlFor="new-property-type"
              className="mb-1 block text-xs font-medium text-ink-secondary"
            >
              Type
            </label>
            <select
              id="new-property-type"
              value={newColType}
              onChange={(e) => setNewColType(e.target.value as PropertyType)}
              className="w-full rounded-md border border-line-subtle bg-canvas px-2.5 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
            >
              {PROPERTY_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {needsChoices && (
            <div className="min-w-[220px] flex-1">
              <label
                htmlFor="new-property-choices"
                className="mb-1 block text-xs font-medium text-ink-secondary"
              >
                Choices (comma-separated)
              </label>
              <input
                id="new-property-choices"
                type="text"
                value={newColChoices}
                onChange={(e) => setNewColChoices(e.target.value)}
                placeholder="Backend, Frontend, Design"
                className="w-full rounded-md border border-line-subtle bg-canvas px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>
          )}

          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={colSubmitting}>
              {colSubmitting ? 'Adding...' : 'Add column'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setShowAddColumn(false);
                setColError(null);
              }}
            >
              Cancel
            </Button>
          </div>

          {colError && (
            <p role="alert" className="w-full text-xs font-medium text-status-danger">
              {colError}
            </p>
          )}
        </form>
      )}

      {canEdit && (
        <div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onAddRow}
            disabled={addingRow}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" />
            {addingRow ? 'Adding row...' : 'New row'}
          </Button>
        </div>
      )}
    </div>
  );
}
