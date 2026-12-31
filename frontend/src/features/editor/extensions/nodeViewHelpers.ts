import type { NodeViewRendererOptions } from '@tiptap/core';

/**
 * Prevents ProseMirror from intercepting keyboard/pointer events inside
 * interactive React controls (inputs, buttons, selects) hosted within a NodeView,
 * while letting Tiptap's default ignoreMutation isolate React portal wrappers cleanly.
 */
export const interactiveNodeViewOptions: Partial<NodeViewRendererOptions> = {
  stopEvent: ({ event }) => {
    const target = event.target as HTMLElement | null;
    if (!target) return false;
    return Boolean(target.closest('input, textarea, select, button, [data-node-control]'));
  },
};
