import type { Editor } from '@tiptap/core';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Plus,
  Redo2,
  Save,
  Table2,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import {
  BLOCK_COMMANDS,
  deleteTopLevelBlock,
  duplicateTopLevelBlock,
  getActiveTopLevelBlockIndex,
  moveTopLevelBlock,
} from './editor.utils';
import { InlineFormattingControls } from './InlineSelectionBar';

export type EditorSaveState =
  | 'saved'
  | 'dirty'
  | 'saving'
  | 'retrying'
  | 'conflict'
  | 'error';

interface EditorToolbarProps {
  editor: Editor;
  version: number;
  saveState: EditorSaveState;
  retryAttempt?: number;
  maxRetries?: number;
  onSaveNow: () => void;
}

function getCurrentBlockSelectValue(editor: Editor): string {
  if (editor.isActive('heading', { level: 1 })) return 'heading1';
  if (editor.isActive('heading', { level: 2 })) return 'heading2';
  if (editor.isActive('heading', { level: 3 })) return 'heading3';
  if (editor.isActive('bulletList')) return 'bulletList';
  if (editor.isActive('orderedList')) return 'orderedList';
  if (editor.isActive('taskList')) return 'taskList';
  if (editor.isActive('codeBlock')) return 'codeBlock';
  if (editor.isActive('blockquote')) return 'blockquote';
  return 'paragraph';
}

export function EditorToolbar({
  editor,
  version,
  saveState,
  retryAttempt = 0,
  maxRetries = 3,
  onSaveNow,
}: EditorToolbarProps) {
  const [showInsertMenu, setShowInsertMenu] = useState(false);

  const activeIdx = getActiveTopLevelBlockIndex(editor);
  const blockCount = editor.state.doc.childCount;
  const inTable = editor.isActive('table');

  const handleTurnInto = (value: string) => {
    const cmd = BLOCK_COMMANDS.find((c) => c.id === value);
    if (cmd) cmd.execute(editor);
  };

  return (
    <div className="sticky top-0 z-20 rounded-xl border border-line-subtle bg-elevated/95 px-3 py-2 backdrop-blur-sm shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Undo / Redo */}
          <button
            type="button"
            aria-label="Undo"
            disabled={!editor.can().undo()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().undo().run()}
            className="flex h-7 w-7 items-center justify-center rounded text-ink-secondary hover:bg-muted hover:text-ink disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Redo"
            disabled={!editor.can().redo()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().redo().run()}
            className="flex h-7 w-7 items-center justify-center rounded text-ink-secondary hover:bg-muted hover:text-ink disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <span className="mx-1 h-4 w-px bg-line-subtle" aria-hidden="true" />

          {/* Block Type Switcher */}
          <select
            aria-label="Block type"
            value={getCurrentBlockSelectValue(editor)}
            onChange={(e) => handleTurnInto(e.target.value)}
            className="h-7 rounded-md border border-line-subtle bg-canvas px-2 text-xs font-medium text-ink"
          >
            <option value="paragraph">Paragraph</option>
            <option value="heading1">Heading 1</option>
            <option value="heading2">Heading 2</option>
            <option value="heading3">Heading 3</option>
            <option value="bulletList">Bullet List</option>
            <option value="orderedList">Numbered List</option>
            <option value="taskList">Checklist</option>
            <option value="codeBlock">Code Block</option>
            <option value="blockquote">Quote</option>
          </select>

          <span className="mx-1 h-4 w-px bg-line-subtle" aria-hidden="true" />

          {/* Inline Marks */}
          <InlineFormattingControls editor={editor} />

          <span className="mx-1 h-4 w-px bg-line-subtle" aria-hidden="true" />

          {/* + Insert Block Dropdown (All 16 Types) */}
          <div className="relative">
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-expanded={showInsertMenu}
              onClick={() => setShowInsertMenu((prev) => !prev)}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Insert block
            </Button>

            {showInsertMenu && (
              <div
                role="menu"
                aria-label="All block types"
                className="absolute left-0 top-9 z-40 max-h-80 w-72 overflow-y-auto rounded-lg border border-line-default bg-elevated p-1.5 shadow-elevated"
              >
                {BLOCK_COMMANDS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      item.execute(editor);
                      setShowInsertMenu(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-muted"
                  >
                    <span className="font-medium text-ink">{item.label}</span>
                    <span className="text-[11px] text-ink-tertiary">{item.category}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Active Block Reorder & Actions */}
          <div className="flex items-center gap-0.5 border-l border-line-subtle pl-1.5">
            <button
              type="button"
              aria-label="Move block up"
              disabled={activeIdx <= 0}
              onClick={() => moveTopLevelBlock(editor, activeIdx, activeIdx - 1)}
              className="flex h-7 w-7 items-center justify-center rounded text-ink-secondary hover:bg-muted hover:text-ink disabled:opacity-40"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Move block down"
              disabled={activeIdx < 0 || activeIdx >= blockCount - 1}
              onClick={() => moveTopLevelBlock(editor, activeIdx, activeIdx + 1)}
              className="flex h-7 w-7 items-center justify-center rounded text-ink-secondary hover:bg-muted hover:text-ink disabled:opacity-40"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Duplicate block"
              disabled={activeIdx < 0}
              onClick={() => duplicateTopLevelBlock(editor, activeIdx)}
              className="flex h-7 w-7 items-center justify-center rounded text-ink-secondary hover:bg-muted hover:text-ink disabled:opacity-40"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Delete active block"
              disabled={activeIdx < 0}
              onClick={() => deleteTopLevelBlock(editor, activeIdx)}
              className="flex h-7 w-7 items-center justify-center rounded text-ink-secondary hover:bg-muted hover:text-status-danger disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {inTable && (
            <div className="flex items-center gap-1 border-l border-line-subtle pl-1.5">
              <Table2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <button
                type="button"
                onClick={() => editor.chain().focus().addRowAfter().run()}
                className="rounded px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary hover:bg-muted hover:text-ink"
              >
                +Row
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().addColumnAfter().run()}
                className="rounded px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary hover:bg-muted hover:text-ink"
              >
                +Col
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteTable().run()}
                className="rounded px-1.5 py-0.5 text-[11px] font-medium text-status-danger hover:bg-muted"
              >
                Remove table
              </button>
            </div>
          )}
        </div>

        {/* Save Status + Save Trigger */}
        <div className="flex items-center gap-2">
          {saveState === 'saved' && (
            <Badge variant="success" data-testid="save-status">
              Saved · v{version}
            </Badge>
          )}
          {saveState === 'dirty' && (
            <Badge variant="warning" data-testid="save-status">
              Unsaved changes
            </Badge>
          )}
          {saveState === 'saving' && (
            <Badge variant="accent" data-testid="save-status">
              Saving...
            </Badge>
          )}
          {saveState === 'retrying' && (
            <Badge variant="warning" data-testid="save-status">
              Retrying ({retryAttempt}/{maxRetries})...
            </Badge>
          )}
          {saveState === 'conflict' && (
            <Badge variant="warning" data-testid="save-status">
              Version conflict
            </Badge>
          )}
          {saveState === 'error' && (
            <Badge variant="warning" data-testid="save-status">
              Save failed
            </Badge>
          )}

          <Button
            type="button"
            size="sm"
            variant={saveState === 'dirty' || saveState === 'error' ? 'primary' : 'outline'}
            isLoading={saveState === 'saving'}
            onClick={onSaveNow}
            leftIcon={<Save className="h-3.5 w-3.5" />}
          >
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}
