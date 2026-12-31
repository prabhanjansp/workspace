import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { WorkSpaceEditor } from '../features/editor/WorkSpaceEditor';
import type { TiptapDocumentJson } from '../features/pages/pages.api';

const BASE_DOC: TiptapDocumentJson = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Initial' }] }],
};

describe('Phase 5 Autosave Hardening, Retry Backoff, AbortController & Navigation Guard', () => {
  it('triggers maxWait save during continuous typing and recovers via exponential retry backoff', async () => {
    const user = userEvent.setup();
    let attempts = 0;

    const onSaveDocument = vi.fn(async ({ document }) => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error('Network offline');
      }
      return { version: 2, document };
    });

    render(
      <WorkSpaceEditor
        pageId="page-auto"
        initialVersion={1}
        initialDocument={BASE_DOC}
        canEdit
        debounceMs={80}
        maxWaitMs={140}
        retryDelaysMs={[40, 80]}
        onSaveDocument={onSaveDocument}
        onReloadLatest={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Bold' }));
    await user.click(screen.getByRole('button', { name: /Insert block/i }));
    await user.click(screen.getByRole('menuitem', { name: /Divider/i }));

    // First attempt fails -> Retrying (1/2)... -> automatic retry succeeds
    await waitFor(
      () => {
        expect(onSaveDocument.mock.calls.length).toBeGreaterThanOrEqual(2);
      },
      { timeout: 2000 },
    );

    await waitFor(() => {
      expect(screen.getByTestId('save-status')).toHaveTextContent('Saved · v2');
    });
  });

  it('aborts a stalled save request via AbortController when manual Save is re-triggered', async () => {
    const user = userEvent.setup();
    const signals: AbortSignal[] = [];

    const onSaveDocument = vi.fn(async ({ document, signal }) => {
      if (signal) signals.push(signal);
      if (signals.length === 1) {
        return new Promise<{ version: number; document: TiptapDocumentJson }>((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }
      return { version: 2, document };
    });

    render(
      <WorkSpaceEditor
        pageId="page-abort"
        initialVersion={1}
        initialDocument={BASE_DOC}
        canEdit
        debounceMs={5000}
        onSaveDocument={onSaveDocument}
        onReloadLatest={vi.fn()}
      />,
    );

    // First save starts and hangs; pressing Ctrl+S supersedes and aborts the stalled save cleanly
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(signals).toHaveLength(1);
    expect(signals[0]?.aborted).toBe(false);

    await user.keyboard('{Control>}s{/Control}');
    expect(signals[0]?.aborted).toBe(true);

    await waitFor(() => {
      expect(screen.getByTestId('save-status')).toHaveTextContent('Saved · v2');
    });
  });

  it('blocks route navigation via React Router useBlocker when unsaved changes exist and allows Save & leave', async () => {
    const user = userEvent.setup();
    const onSaveDocument = vi.fn(async ({ document }) => ({
      version: 2,
      document,
    }));

    const router = createMemoryRouter(
      [
        {
          path: '/editor',
          element: (
            <div>
              <Link to="/other">Go elsewhere</Link>
              <WorkSpaceEditor
                pageId="page-nav"
                initialVersion={1}
                initialDocument={BASE_DOC}
                canEdit
                debounceMs={10000}
                maxWaitMs={10000}
                onSaveDocument={onSaveDocument}
                onReloadLatest={vi.fn()}
              />
            </div>
          ),
        },
        {
          path: '/other',
          element: <div data-testid="other-destination">Other route reached</div>,
        },
      ],
      { initialEntries: ['/editor'] },
    );

    render(<RouterProvider router={router} />);

    // Introduce an unsaved edit without waiting for 10s debounce
    await user.click(screen.getByRole('button', { name: /Insert block/i }));
    await user.click(screen.getByRole('menuitem', { name: /Divider/i }));

    await act(async () => {
      await user.click(screen.getByRole('link', { name: 'Go elsewhere' }));
    });

    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    });
    expect(screen.getByText(/Unsaved changes on this page/i)).toBeInTheDocument();

    // Save & leave commits pending edits and completes navigation cleanly
    await user.click(screen.getByRole('button', { name: 'Save & leave' }));

    await waitFor(() => {
      expect(screen.getByTestId('other-destination')).toBeInTheDocument();
    });
    expect(onSaveDocument).toHaveBeenCalledTimes(1);
  });
});
