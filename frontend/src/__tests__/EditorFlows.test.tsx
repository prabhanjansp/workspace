import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BLOCK_COMMANDS } from '../features/editor/editor.utils';
import { WorkSpaceEditor } from '../features/editor/WorkSpaceEditor';
import type { TiptapDocumentJson } from '../features/pages/pages.api';
import { ApiClientError } from '../lib/api-client';

const SAMPLE_DOC: TiptapDocumentJson = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'First Heading' }],
    },
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Second paragraph' }],
    },
  ],
};

describe('Phase 4 Tiptap Block Editor', () => {
  it('exposes all 16 block commands, inserts custom Callout & Toggle blocks, reorders, and saves', async () => {
    expect(BLOCK_COMMANDS).toHaveLength(16);

    const user = userEvent.setup();
    const onSaveDocument = vi.fn(async ({ document }) => ({
      version: 2,
      document,
    }));

    render(
      <WorkSpaceEditor
        pageId="page-1"
        initialVersion={1}
        initialDocument={SAMPLE_DOC}
        canEdit
        onSaveDocument={onSaveDocument}
        onReloadLatest={vi.fn()}
      />,
    );

    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved · v1');

    // Open Insert block menu and insert Callout & Toggle blocks
    await user.click(screen.getByRole('button', { name: /Insert block/i }));
    const items = screen.getAllByRole('menuitem');
    expect(items).toHaveLength(16);

    await user.click(screen.getByRole('menuitem', { name: /Callout/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Warning' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Insert block/i }));
    await user.click(screen.getByRole('menuitem', { name: /Toggle Block/i }));
    await waitFor(() => {
      expect(screen.getByLabelText('Toggle title')).toBeInTheDocument();
    });

    // Move the active block up and save
    await user.click(screen.getByRole('button', { name: 'Move block up' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(onSaveDocument).toHaveBeenCalledTimes(1);
    });
    const savedCall = onSaveDocument.mock.calls[0]?.[0];
    expect(savedCall.expectedVersion).toBe(1);
    expect(savedCall.document.content.some((b: { type: string }) => b.type === 'callout')).toBe(true);
    expect(savedCall.document.content.some((b: { type: string }) => b.type === 'toggle')).toBe(true);
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved · v2');
  });

  it('displays conflict recovery UI on 409 CONFLICT and enforces read-only mode for viewers', async () => {
    const user = userEvent.setup();
    const onReloadLatest = vi.fn();
    const onSaveConflict = vi.fn(async () => {
      throw new ApiClientError(409, 'CONFLICT', 'Stale version');
    });

    const { rerender } = render(
      <WorkSpaceEditor
        pageId="page-conflict"
        initialVersion={3}
        initialDocument={SAMPLE_DOC}
        canEdit
        onSaveDocument={onSaveConflict}
        onReloadLatest={onReloadLatest}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/updated elsewhere/i);
    });

    await user.click(screen.getByRole('button', { name: /Reload latest/i }));
    expect(onReloadLatest).toHaveBeenCalledTimes(1);

    // Read-only mode hides editing toolbar while still rendering content
    rerender(
      <WorkSpaceEditor
        pageId="page-readonly"
        initialVersion={3}
        initialDocument={{
          type: 'doc',
          content: [
            {
              type: 'toggle',
              attrs: { title: 'Viewer Toggle', open: true },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Readonly content' }] }],
            },
          ],
        }}
        canEdit={false}
        onSaveDocument={onSaveConflict}
        onReloadLatest={onReloadLatest}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Viewer Toggle')).toBeInTheDocument();
    });
  });
});
