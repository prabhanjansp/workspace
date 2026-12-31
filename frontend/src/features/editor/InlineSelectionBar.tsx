import type { Editor } from '@tiptap/core';
import {
  Bold,
  Code,
  Highlighter,
  Italic,
  Link2,
  Palette,
  Strikethrough,
  Underline as UnderlineIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import {
  HIGHLIGHT_COLOR_OPTIONS,
  isSafeEditorUrl,
  TEXT_COLOR_OPTIONS,
} from './editor.utils';

interface InlineFormattingControlsProps {
  editor: Editor;
  compact?: boolean;
}

export function InlineFormattingControls({
  editor,
  compact = false,
}: InlineFormattingControlsProps) {
  const [openMenu, setOpenMenu] = useState<'color' | 'highlight' | 'link' | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  const toggleMenu = (target: 'color' | 'highlight' | 'link') => {
    if (target === 'link') {
      const currentHref = editor.getAttributes('link').href as string | undefined;
      setLinkInput(currentHref ?? 'https://');
      setLinkError(null);
    }
    setOpenMenu((prev) => (prev === target ? null : target));
  };

  const applyLink = () => {
    const trimmed = linkInput.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setOpenMenu(null);
      return;
    }
    if (!isSafeEditorUrl(trimmed, true)) {
      setLinkError('Use http://, https://, mailto:, or /path');
      return;
    }
    editor.chain().focus().setLink({ href: trimmed }).run();
    setOpenMenu(null);
  };

  const btnClass = (active: boolean) =>
    cn(
      'flex h-7 w-7 items-center justify-center rounded text-xs transition-colors',
      active ? 'bg-accent-soft text-accent' : 'text-ink-secondary hover:bg-muted hover:text-ink',
    );

  return (
    <div className="relative flex flex-wrap items-center gap-0.5">
      <button
        type="button"
        aria-label="Bold"
        aria-pressed={editor.isActive('bold')}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().toggleBold().run()}
        className={btnClass(editor.isActive('bold'))}
      >
        <Bold className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label="Italic"
        aria-pressed={editor.isActive('italic')}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().toggleItalic().run()}
        className={btnClass(editor.isActive('italic'))}
      >
        <Italic className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label="Underline"
        aria-pressed={editor.isActive('underline')}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        className={btnClass(editor.isActive('underline'))}
      >
        <UnderlineIcon className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label="Strikethrough"
        aria-pressed={editor.isActive('strike')}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().toggleStrike().run()}
        className={btnClass(editor.isActive('strike'))}
      >
        <Strikethrough className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label="Inline code"
        aria-pressed={editor.isActive('code')}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().toggleCode().run()}
        className={btnClass(editor.isActive('code'))}
      >
        <Code className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        aria-label={compact ? 'Selection text color' : 'Text color'}
        aria-expanded={openMenu === 'color'}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => toggleMenu('color')}
        className={btnClass(Boolean(editor.getAttributes('textStyle').color))}
      >
        <Palette className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        aria-label={compact ? 'Selection highlight' : 'Background color'}
        aria-expanded={openMenu === 'highlight'}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => toggleMenu('highlight')}
        className={btnClass(editor.isActive('highlight'))}
      >
        <Highlighter className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        aria-label={compact ? 'Selection link' : 'Insert link'}
        aria-pressed={editor.isActive('link')}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => toggleMenu('link')}
        className={btnClass(editor.isActive('link'))}
      >
        <Link2 className="h-3.5 w-3.5" />
      </button>

      {openMenu === 'color' && (
        <div
          role="menu"
          aria-label="Text color palette"
          className="absolute left-0 top-9 z-40 flex items-center gap-1.5 rounded-lg border border-line-default bg-elevated p-2 shadow-elevated"
        >
          {TEXT_COLOR_OPTIONS.map((opt) => (
            <button
              key={opt.label}
              type="button"
              title={opt.label}
              aria-label={`Text color ${opt.label}`}
              onClick={() => {
                if (opt.value) {
                  editor.chain().focus().setColor(opt.value).run();
                } else {
                  editor.chain().focus().unsetColor().run();
                }
                setOpenMenu(null);
              }}
              className="flex h-6 w-6 items-center justify-center rounded border border-line-subtle hover:border-line-strong"
            >
              <span className={cn('h-3.5 w-3.5 rounded-full', opt.swatchClass)} />
            </button>
          ))}
        </div>
      )}

      {openMenu === 'highlight' && (
        <div
          role="menu"
          aria-label="Background highlight palette"
          className="absolute left-12 top-9 z-40 flex items-center gap-1.5 rounded-lg border border-line-default bg-elevated p-2 shadow-elevated"
        >
          {HIGHLIGHT_COLOR_OPTIONS.map((opt) => (
            <button
              key={opt.label}
              type="button"
              title={opt.label}
              aria-label={`Highlight ${opt.label}`}
              onClick={() => {
                if (opt.value) {
                  editor.chain().focus().setHighlight({ color: opt.value }).run();
                } else {
                  editor.chain().focus().unsetHighlight().run();
                }
                setOpenMenu(null);
              }}
              className="flex h-6 w-6 items-center justify-center rounded border border-line-subtle hover:border-line-strong"
            >
              <span className={cn('h-3.5 w-3.5 rounded', opt.swatchClass)} />
            </button>
          ))}
        </div>
      )}

      {openMenu === 'link' && (
        <div className="absolute left-0 top-9 z-40 w-64 space-y-2 rounded-lg border border-line-default bg-elevated p-2.5 shadow-elevated">
          <input
            aria-label="Link URL"
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              }
            }}
            placeholder="https://..."
            className="h-7 w-full rounded border border-line-subtle bg-canvas px-2 text-xs text-ink"
          />
          {linkError && <p className="text-[11px] text-status-danger">{linkError}</p>}
          <div className="flex items-center justify-between gap-2">
            <Button type="button" size="sm" onClick={applyLink}>
              Apply
            </Button>
            {editor.isActive('link') && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  editor.chain().focus().unsetLink().run();
                  setOpenMenu(null);
                }}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
