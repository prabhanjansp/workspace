import { Calendar, Plus, Trash2, User } from 'lucide-react';
import { useMemo, useState, type DragEvent, type FormEvent } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import type { WorkspaceMemberDto } from '../workspace/workspace.api';
import type { DatabasePropertyDto, DatabaseRowDto, PropertyChoiceOption } from './databases.api';

interface KanbanViewProps {
  properties: DatabasePropertyDto[];
  rows: DatabaseRowDto[];
  members: WorkspaceMemberDto[];
  canEdit: boolean;
  onMoveRow: (rowId: string, groupPropertyId: string, choiceId: string | null) => void;
  onAddCard: (groupPropertyId: string, choiceId: string | null, title: string) => Promise<void>;
  onDeleteRow: (rowId: string) => void;
}

const UNCATEGORIZED_ID = '__uncategorized__';

export function KanbanView({
  properties,
  rows,
  members,
  canEdit,
  onMoveRow,
  onAddCard,
  onDeleteRow,
}: KanbanViewProps) {
  const groupableProps = useMemo(
    () => properties.filter((p) => p.type === 'STATUS' || p.type === 'SELECT'),
    [properties],
  );

  const [selectedGroupPropId, setSelectedGroupPropId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);
  const [addingColumnId, setAddingColumnId] = useState<string | null>(null);
  const [newCardTitle, setNewCardTitle] = useState('');
  const [submittingCard, setSubmittingCard] = useState(false);

  const groupProperty =
    groupableProps.find((p) => p.id === selectedGroupPropId) ??
    groupableProps.find((p) => p.type === 'STATUS') ??
    groupableProps[0];

  const primaryProp = properties.find((p) => p.isPrimary) ?? properties[0];
  const secondaryProps = properties.filter(
    (p) => p.id !== primaryProp?.id && p.id !== groupProperty?.id,
  );

  if (!groupProperty) {
    return (
      <div className="rounded-xl border border-dashed border-line-subtle bg-surface-elevated p-8 text-center">
        <p className="text-sm font-medium text-ink">No Status or Select column found</p>
        <p className="mt-1 text-xs text-ink-secondary">
          Switch to Table view and add a Status or Select property to organize cards into Kanban
          columns.
        </p>
      </div>
    );
  }

  const configuredChoices: PropertyChoiceOption[] = groupProperty.options.choices ?? [];
  const validChoiceSet = new Set(configuredChoices.map((c) => c.id));

  const columns: Array<{ id: string; label: string; color: PropertyChoiceOption['color']; choiceId: string | null }> =
    configuredChoices.map((c) => ({
      id: c.id,
      label: c.label,
      color: c.color,
      choiceId: c.id,
    }));

  const uncategorizedRows = rows.filter((row) => {
    const val = row.cells[groupProperty.id];
    return typeof val !== 'string' || !validChoiceSet.has(val);
  });

  if (uncategorizedRows.length > 0 || columns.length === 0) {
    columns.push({
      id: UNCATEGORIZED_ID,
      label: 'No Status',
      color: 'neutral',
      choiceId: null,
    });
  }

  const handleDrop = (e: DragEvent<HTMLElement>, targetChoiceId: string | null) => {
    e.preventDefault();
    setDragOverColumn(null);
    if (!canEdit) return;
    const rowId = e.dataTransfer.getData('text/plain');
    if (rowId) {
      onMoveRow(rowId, groupProperty.id, targetChoiceId);
    }
  };

  const handleAddCardSubmit = async (e: FormEvent, targetChoiceId: string | null) => {
    e.preventDefault();
    const title = newCardTitle.trim();
    if (!title) return;
    setSubmittingCard(true);
    try {
      await onAddCard(groupProperty.id, targetChoiceId, title);
      setNewCardTitle('');
      setAddingColumnId(null);
    } finally {
      setSubmittingCard(false);
    }
  };

  return (
    <div className="space-y-4">
      {groupableProps.length > 1 && (
        <div className="flex items-center gap-2 text-xs text-ink-secondary">
          <label htmlFor="kanban-group-by" className="font-medium">
            Group columns by
          </label>
          <select
            id="kanban-group-by"
            value={groupProperty.id}
            onChange={(e) => setSelectedGroupPropId(e.target.value)}
            className="rounded-md border border-line-subtle bg-canvas px-2 py-1 text-xs text-ink"
          >
            {groupableProps.map((prop) => (
              <option key={prop.id} value={prop.id}>
                {prop.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {columns.map((col) => {
          const columnRows =
            col.id === UNCATEGORIZED_ID
              ? uncategorizedRows
              : rows.filter((r) => r.cells[groupProperty.id] === col.choiceId);

          return (
            <section
              key={col.id}
              aria-label={`Kanban column ${col.label}`}
              onDragOver={(e) => {
                if (!canEdit) return;
                e.preventDefault();
                setDragOverColumn(col.id);
              }}
              onDragLeave={() => setDragOverColumn(null)}
              onDrop={(e) => handleDrop(e, col.choiceId)}
              className={cn(
                'flex min-h-[260px] flex-col rounded-xl border border-line-subtle bg-surface-elevated p-3 transition-colors',
                dragOverColumn === col.id && 'border-accent bg-accent-soft/20',
              )}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant={col.color}>{col.label}</Badge>
                  <span className="text-xs font-medium text-ink-tertiary">{columnRows.length}</span>
                </div>
              </div>

              <div className="flex-1 space-y-2.5">
                {columnRows.map((row) => {
                  const titleRaw = primaryProp ? row.cells[primaryProp.id] : null;
                  const cardTitle =
                    typeof titleRaw === 'string' && titleRaw.trim() ? titleRaw : 'Untitled card';

                  return (
                    <article
                      key={row.id}
                      draggable={canEdit}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', row.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      className="rounded-lg border border-line-subtle bg-canvas p-3 shadow-xs transition-shadow hover:shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-medium text-ink">{cardTitle}</h4>
                        {canEdit && (
                          <button
                            type="button"
                            aria-label={`Delete card ${cardTitle}`}
                            onClick={() => onDeleteRow(row.id)}
                            className="rounded p-0.5 text-ink-tertiary hover:bg-surface-hover hover:text-status-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Secondary card badges */}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {secondaryProps.map((prop) => {
                          const cellVal = row.cells[prop.id];
                          if (cellVal === null || cellVal === undefined) return null;

                          if (prop.type === 'SELECT' || prop.type === 'STATUS') {
                            const choice = (prop.options.choices ?? []).find((c) => c.id === cellVal);
                            return (
                              <Badge key={prop.id} variant={choice?.color ?? 'neutral'}>
                                {choice?.label ?? String(cellVal)}
                              </Badge>
                            );
                          }

                          if (prop.type === 'MULTI_SELECT' && Array.isArray(cellVal)) {
                            return cellVal.map((tagId) => {
                              const choice = (prop.options.choices ?? []).find((c) => c.id === tagId);
                              return (
                                <Badge key={`${prop.id}-${tagId}`} variant={choice?.color ?? 'neutral'}>
                                  {choice?.label ?? tagId}
                                </Badge>
                              );
                            });
                          }

                          if (prop.type === 'PERSON' && typeof cellVal === 'string') {
                            const member = members.find((m) => m.userId === cellVal);
                            return (
                              <span
                                key={prop.id}
                                className="inline-flex items-center gap-1 rounded bg-surface-elevated px-1.5 py-0.5 text-[11px] text-ink-secondary"
                              >
                                <User className="h-3 w-3" />
                                {member?.displayName ?? 'Member'}
                              </span>
                            );
                          }

                          if (prop.type === 'DATE' && typeof cellVal === 'string') {
                            return (
                              <span
                                key={prop.id}
                                className="inline-flex items-center gap-1 rounded bg-surface-elevated px-1.5 py-0.5 text-[11px] text-ink-secondary"
                              >
                                <Calendar className="h-3 w-3" />
                                {cellVal.slice(0, 10)}
                              </span>
                            );
                          }

                          if (prop.type === 'NUMBER' && typeof cellVal === 'number') {
                            return (
                              <Badge key={prop.id} variant="neutral">
                                {prop.name}: {cellVal}
                              </Badge>
                            );
                          }

                          return null;
                        })}
                      </div>

                      {canEdit && configuredChoices.length > 0 && (
                        <div className="mt-2.5 border-t border-line-subtle pt-2">
                          <label className="flex items-center justify-between gap-2 text-[11px] text-ink-tertiary">
                            <span>Move to</span>
                            <select
                              aria-label={`Move ${cardTitle} column`}
                              value={typeof row.cells[groupProperty.id] === 'string' ? String(row.cells[groupProperty.id]) : ''}
                              onChange={(e) =>
                                onMoveRow(row.id, groupProperty.id, e.target.value || null)
                              }
                              className="rounded border border-line-subtle bg-canvas px-1.5 py-0.5 text-[11px] text-ink"
                            >
                              <option value="">No Status</option>
                              {configuredChoices.map((choice) => (
                                <option key={choice.id} value={choice.id}>
                                  {choice.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>

              {canEdit && (
                <div className="mt-3 pt-2">
                  {addingColumnId === col.id ? (
                    <form onSubmit={(e) => void handleAddCardSubmit(e, col.choiceId)} className="space-y-2">
                      <input
                        type="text"
                        aria-label={`New card title in ${col.label}`}
                        value={newCardTitle}
                        onChange={(e) => setNewCardTitle(e.target.value)}
                        placeholder="Task or card title..."
                        autoFocus
                        className="w-full rounded-md border border-line-subtle bg-canvas px-2.5 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5">
                        <Button type="submit" size="sm" disabled={submittingCard}>
                          {submittingCard ? 'Adding...' : 'Add'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setAddingColumnId(null);
                            setNewCardTitle('');
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setAddingColumnId(col.id);
                        setNewCardTitle('');
                      }}
                      className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add card in {col.label}
                    </button>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
