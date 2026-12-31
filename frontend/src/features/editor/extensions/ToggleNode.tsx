import { Node, mergeAttributes } from '@tiptap/core';
import {
  NodeViewContent,
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from '@tiptap/react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { interactiveNodeViewOptions } from './nodeViewHelpers';

function ToggleNodeView({ node, editor, updateAttributes }: ReactNodeViewProps) {
  const title = typeof node.attrs.title === 'string' ? node.attrs.title : 'Toggle section';
  const attrOpen = node.attrs.open !== false;
  const [viewerOpen, setViewerOpen] = useState(attrOpen);
  const isOpen = editor.isEditable ? attrOpen : viewerOpen;

  const handleToggle = () => {
    if (editor.isEditable) {
      updateAttributes({ open: !attrOpen });
    } else {
      setViewerOpen((prev) => !prev);
    }
  };

  return (
    <NodeViewWrapper
      data-type="toggle"
      className="my-2 rounded-lg border border-line-subtle bg-sidebar/40 px-3.5 py-2.5"
    >
      <div className="flex items-center gap-2" contentEditable={false} data-node-control>
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Collapse toggle block' : 'Expand toggle block'}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-secondary hover:bg-muted hover:text-ink"
        >
          {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>

        {editor.isEditable ? (
          <input
            aria-label="Toggle title"
            value={title}
            onChange={(e) => updateAttributes({ title: e.target.value })}
            placeholder="Toggle heading..."
            className="w-full bg-transparent text-sm font-semibold text-ink focus:outline-none"
          />
        ) : (
          <span className="text-sm font-semibold text-ink">{title || 'Toggle section'}</span>
        )}
      </div>

      {isOpen && (
        <div className="mt-2 border-l-2 border-line-subtle pl-6">
          <NodeViewContent className="min-w-0 [&>p]:m-0" />
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const ToggleNode = Node.create({
  name: 'toggle',
  group: 'block',
  content: 'block+',
  defining: true,
  draggable: true,

  addAttributes() {
    return {
      title: { default: 'Toggle section' },
      open: { default: true },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="toggle"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'toggle' }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ToggleNodeView, interactiveNodeViewOptions);
  },
});
