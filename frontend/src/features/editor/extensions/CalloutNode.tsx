import { Node, mergeAttributes } from '@tiptap/core';
import {
  NodeViewContent,
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from '@tiptap/react';
import { AlertTriangle, CheckCircle2, Info, Sparkles } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { interactiveNodeViewOptions } from './nodeViewHelpers';

type CalloutTone = 'info' | 'warning' | 'success' | 'note';

const TONE_META: Record<
  CalloutTone,
  { label: string; wrapperClass: string; badgeClass: string; Icon: typeof Info }
> = {
  info: {
    label: 'Info',
    wrapperClass: 'border-accent/30 bg-accent-soft/60',
    badgeClass: 'text-accent',
    Icon: Info,
  },
  success: {
    label: 'Success',
    wrapperClass: 'border-status-success/30 bg-status-success/10',
    badgeClass: 'text-status-success',
    Icon: CheckCircle2,
  },
  warning: {
    label: 'Warning',
    wrapperClass: 'border-status-warning/30 bg-status-warning/10',
    badgeClass: 'text-status-warning',
    Icon: AlertTriangle,
  },
  note: {
    label: 'Tip',
    wrapperClass: 'border-line-default bg-sidebar',
    badgeClass: 'text-ink-secondary',
    Icon: Sparkles,
  },
};

function CalloutNodeView({ node, editor, updateAttributes }: ReactNodeViewProps) {
  const tone = ((node.attrs.tone as CalloutTone) || 'info') in TONE_META
    ? (node.attrs.tone as CalloutTone)
    : 'info';
  const meta = TONE_META[tone];
  const Icon = meta.Icon;

  return (
    <NodeViewWrapper
      data-type="callout"
      className={cn(
        'my-2 flex items-start gap-3 rounded-lg border px-4 py-3 transition-colors',
        meta.wrapperClass,
      )}
    >
      <div className="mt-0.5 flex shrink-0 items-center gap-1.5" contentEditable={false} data-node-control>
        <Icon className={cn('h-4 w-4', meta.badgeClass)} aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        {editor.isEditable && (
          <div
            className="mb-1.5 flex flex-wrap items-center gap-1"
            contentEditable={false}
            data-node-control
          >
            {(Object.keys(TONE_META) as CalloutTone[]).map((candidate) => (
              <button
                key={candidate}
                type="button"
                onClick={() => updateAttributes({ tone: candidate })}
                className={cn(
                  'rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors',
                  tone === candidate
                    ? 'bg-canvas text-ink shadow-xs'
                    : 'text-ink-tertiary hover:text-ink',
                )}
              >
                {TONE_META[candidate].label}
              </button>
            ))}
          </div>
        )}
        <NodeViewContent className="min-w-0 [&>p]:m-0" />
      </div>
    </NodeViewWrapper>
  );
}

export const CalloutNode = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  draggable: true,

  addAttributes() {
    return {
      emoji: { default: 'info' },
      tone: { default: 'info' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="callout"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'callout' }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView, interactiveNodeViewOptions);
  },
});
