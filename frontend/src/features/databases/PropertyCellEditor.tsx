import { ExternalLink, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { cn } from '../../lib/cn';
import type { WorkspaceMemberDto } from '../workspace/workspace.api';
import type { CellScalarValue, DatabasePropertyDto } from './databases.api';

interface PropertyCellEditorProps {
  property: DatabasePropertyDto;
  rowId: string;
  value: CellScalarValue;
  canEdit: boolean;
  members: WorkspaceMemberDto[];
  onSave: (nextValue: CellScalarValue) => void;
}

function isSafeLink(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function PropertyCellEditor({
  property,
  rowId,
  value,
  canEdit,
  members,
  onSave,
}: PropertyCellEditorProps) {
  const textValue = typeof value === 'string' ? value : value !== null ? String(value) : '';
  const [draftText, setDraftText] = useState(textValue);
  const [urlError, setUrlError] = useState<string | null>(null);

  useEffect(() => {
    setDraftText(textValue);
    setUrlError(null);
  }, [textValue]);

  const choices = property.options.choices ?? [];

  if (property.type === 'CHECKBOX') {
    const checked = value === true;
    return (
      <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
        <input
          type="checkbox"
          aria-label={`${property.name} (${rowId})`}
          checked={checked}
          disabled={!canEdit}
          onChange={(e) => onSave(e.target.checked)}
          className="h-4 w-4 rounded border-line-strong text-accent focus:ring-accent disabled:cursor-not-allowed"
        />
        <span className="sr-only">{checked ? 'Checked' : 'Unchecked'}</span>
      </label>
    );
  }

  if (property.type === 'NUMBER') {
    if (!canEdit) {
      return (
        <span className="text-sm tabular-nums text-ink">
          {typeof value === 'number' ? value : '—'}
        </span>
      );
    }

    const commitNumber = () => {
      const trimmed = draftText.trim();
      if (!trimmed) {
        if (value !== null) onSave(null);
        return;
      }
      const num = Number(trimmed);
      if (Number.isFinite(num) && num !== value) {
        onSave(num);
      } else if (!Number.isFinite(num)) {
        setDraftText(typeof value === 'number' ? String(value) : '');
      }
    };

    return (
      <input
        type="number"
        step="any"
        aria-label={`${property.name} (${rowId})`}
        value={draftText}
        onChange={(e) => setDraftText(e.target.value)}
        onBlur={commitNumber}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          }
        }}
        placeholder="—"
        className="w-full min-w-[72px] rounded border border-transparent bg-transparent px-1.5 py-1 text-sm tabular-nums text-ink hover:border-line-subtle focus:border-accent focus:bg-canvas focus:outline-none"
      />
    );
  }

  if (property.type === 'DATE') {
    if (!canEdit) {
      return <span className="text-xs text-ink-secondary">{textValue || '—'}</span>;
    }

    return (
      <input
        type="date"
        aria-label={`${property.name} (${rowId})`}
        value={textValue ? textValue.slice(0, 10) : ''}
        onChange={(e) => {
          const next = e.target.value;
          onSave(next || null);
        }}
        className="w-full min-w-[125px] rounded border border-transparent bg-transparent px-1.5 py-1 text-xs text-ink hover:border-line-subtle focus:border-accent focus:bg-canvas focus:outline-none"
      />
    );
  }

  if (property.type === 'PERSON') {
    const member = members.find((m) => m.userId === value);
    if (!canEdit) {
      return (
        <span className="text-xs text-ink-secondary">
          {member ? member.displayName : 'Unassigned'}
        </span>
      );
    }

    return (
      <select
        aria-label={`${property.name} (${rowId})`}
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => onSave(e.target.value || null)}
        className="w-full min-w-[120px] rounded border border-transparent bg-transparent px-1.5 py-1 text-xs text-ink hover:border-line-subtle focus:border-accent focus:bg-canvas focus:outline-none"
      >
        <option value="">Unassigned</option>
        {members.map((m) => (
          <option key={m.userId} value={m.userId}>
            {m.displayName}
          </option>
        ))}
      </select>
    );
  }

  if (property.type === 'STATUS' || property.type === 'SELECT') {
    const selectedChoice = choices.find((c) => c.id === value);

    if (!canEdit) {
      return selectedChoice ? (
        <Badge variant={selectedChoice.color}>{selectedChoice.label}</Badge>
      ) : textValue ? (
        <Badge variant="neutral">{textValue}</Badge>
      ) : (
        <span className="text-xs text-ink-tertiary">—</span>
      );
    }

    if (choices.length === 0) {
      return (
        <input
          type="text"
          aria-label={`${property.name} (${rowId})`}
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          onBlur={() => {
            const trimmed = draftText.trim();
            if ((trimmed || null) !== (value ?? null)) {
              onSave(trimmed || null);
            }
          }}
          placeholder="Add tag..."
          className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-xs text-ink hover:border-line-subtle focus:border-accent focus:bg-canvas focus:outline-none"
        />
      );
    }

    return (
      <div className="flex items-center gap-1.5">
        {selectedChoice && <Badge variant={selectedChoice.color}>{selectedChoice.label}</Badge>}
        <select
          aria-label={`${property.name} (${rowId})`}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onSave(e.target.value || null)}
          className={cn(
            'rounded border border-transparent bg-transparent px-1 py-0.5 text-xs text-ink hover:border-line-subtle focus:border-accent focus:bg-canvas focus:outline-none',
            selectedChoice ? 'max-w-[96px]' : 'w-full min-w-[100px]',
          )}
        >
          <option value="">—</option>
          {choices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (property.type === 'MULTI_SELECT') {
    const selectedIds = Array.isArray(value) ? value : [];

    return (
      <div className="flex flex-wrap items-center gap-1">
        {selectedIds.length === 0 && !canEdit && <span className="text-xs text-ink-tertiary">—</span>}
        {selectedIds.map((id) => {
          const choice = choices.find((c) => c.id === id);
          return (
            <Badge key={id} variant={choice?.color ?? 'neutral'} className="gap-1">
              {choice?.label ?? id}
              {canEdit && (
                <button
                  type="button"
                  aria-label={`Remove ${choice?.label ?? id}`}
                  onClick={() => onSave(selectedIds.filter((item) => item !== id))}
                  className="rounded hover:text-ink"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </Badge>
          );
        })}

        {canEdit && choices.length > 0 && (
          <select
            aria-label={`Add ${property.name} (${rowId})`}
            value=""
            onChange={(e) => {
              const id = e.target.value;
              if (!id || selectedIds.includes(id)) return;
              onSave([...selectedIds, id]);
            }}
            className="rounded border border-line-subtle bg-canvas px-1 py-0.5 text-[11px] text-ink-secondary"
          >
            <option value="">+ Tag</option>
            {choices
              .filter((c) => !selectedIds.includes(c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
          </select>
        )}
      </div>
    );
  }

  if (property.type === 'URL') {
    const valid = textValue && isSafeLink(textValue);
    if (!canEdit) {
      return valid ? (
        <a
          href={textValue}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs text-accent underline-offset-2 hover:underline"
        >
          <span className="max-w-[160px] truncate">{textValue}</span>
          <ExternalLink className="h-3 w-3 shrink-0" />
        </a>
      ) : (
        <span className="text-xs text-ink-tertiary">—</span>
      );
    }

    const commitUrl = () => {
      const trimmed = draftText.trim();
      if (!trimmed) {
        setUrlError(null);
        if (value !== null) onSave(null);
        return;
      }
      if (!isSafeLink(trimmed)) {
        setUrlError('Use http(s):// or /');
        return;
      }
      setUrlError(null);
      if (trimmed !== value) {
        onSave(trimmed);
      }
    };

    return (
      <div className="space-y-0.5">
        <div className="flex items-center gap-1">
          <input
            type="url"
            aria-label={`${property.name} (${rowId})`}
            value={draftText}
            onChange={(e) => {
              setDraftText(e.target.value);
              if (urlError) setUrlError(null);
            }}
            onBlur={commitUrl}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            placeholder="https://..."
            className="w-full min-w-[130px] rounded border border-transparent bg-transparent px-1.5 py-1 text-xs text-ink hover:border-line-subtle focus:border-accent focus:bg-canvas focus:outline-none"
          />
          {valid && (
            <a
              href={textValue}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${property.name} link`}
              className="rounded p-1 text-ink-secondary hover:bg-surface-hover hover:text-ink"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
        {urlError && <p className="text-[10px] text-status-danger">{urlError}</p>}
      </div>
    );
  }

  // TEXT default
  if (!canEdit) {
    return (
      <span className={cn('text-sm text-ink', property.isPrimary && 'font-medium')}>
        {textValue || 'Untitled'}
      </span>
    );
  }

  const commitText = () => {
    const trimmed = draftText.trim();
    const nextVal = trimmed || null;
    if (nextVal !== (value ?? null)) {
      onSave(nextVal);
    }
  };

  return (
    <input
      type="text"
      aria-label={`${property.name} (${rowId})`}
      value={draftText}
      onChange={(e) => setDraftText(e.target.value)}
      onBlur={commitText}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      placeholder={property.isPrimary ? 'Untitled row' : 'Empty'}
      className={cn(
        'w-full min-w-[140px] rounded border border-transparent bg-transparent px-1.5 py-1 text-sm text-ink hover:border-line-subtle focus:border-accent focus:bg-canvas focus:outline-none',
        property.isPrimary && 'font-medium',
      )}
    />
  );
}
