import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useState,
} from 'react';
import { cn } from '../../lib/cn';
import type { BlockCommandItem } from './editor.types';

export interface SlashCommandMenuRef {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

interface SlashCommandMenuProps {
  items: BlockCommandItem[];
  command: (item: BlockCommandItem) => void;
}

export const SlashCommandMenu = forwardRef<SlashCommandMenuRef, SlashCommandMenuProps>(
  ({ items, command }, ref) => {
    const [selectedIndex, setSelectedIndex] = useState(0);

    useEffect(() => {
      setSelectedIndex(0);
    }, [items]);

    useImperativeHandle(ref, () => ({
      onKeyDown: (event: KeyboardEvent) => {
        if (items.length === 0) return false;

        if (event.key === 'ArrowUp') {
          setSelectedIndex((prev) => (prev + items.length - 1) % items.length);
          return true;
        }
        if (event.key === 'ArrowDown') {
          setSelectedIndex((prev) => (prev + 1) % items.length);
          return true;
        }
        if (event.key === 'Enter') {
          const item = items[selectedIndex];
          if (item) command(item);
          return true;
        }
        return false;
      },
    }));

    return (
      <div
        role="listbox"
        aria-label="Insert block command menu"
        className="z-50 max-h-80 w-72 overflow-y-auto rounded-lg border border-line-default bg-elevated p-1.5 shadow-elevated"
      >
        {items.length === 0 ? (
          <div className="px-3 py-2 text-xs text-ink-tertiary">No matching block types</div>
        ) : (
          items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={idx === selectedIndex}
              onClick={() => command(item)}
              className={cn(
                'flex w-full items-start justify-between gap-2 rounded-md px-2.5 py-2 text-left transition-colors',
                idx === selectedIndex ? 'bg-accent-soft text-accent' : 'hover:bg-muted text-ink',
              )}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold">{item.label}</p>
                <p className="truncate text-[11px] text-ink-secondary">{item.description}</p>
              </div>
              {item.shortcut && (
                <kbd className="shrink-0 rounded bg-sidebar px-1.5 py-0.5 font-mono text-[10px] text-ink-tertiary">
                  {item.shortcut}
                </kbd>
              )}
            </button>
          ))
        )}
      </div>
    );
  },
);

SlashCommandMenu.displayName = 'SlashCommandMenu';
