import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PageAttachmentsPanel } from '../features/attachments/PageAttachmentsPanel';
import { WorkSpaceEditor } from '../features/editor/WorkSpaceEditor';

describe('Phase 5 S3 Attachments Panel & Image Block Uploader', () => {
  it('uploads, lists, downloads, and deletes files while hiding write controls for viewers', async () => {
    const user = userEvent.setup();
    const now = new Date().toISOString();
    let storedAttachments: Array<{
      id: string;
      workspaceId: string;
      pageId: string;
      uploaderId: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      status: 'READY';
      createdAt: string;
    }> = [];

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/workspaces/ws-1/attachments/presign') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              attachment: {
                id: 'att-1',
                workspaceId: 'ws-1',
                pageId: 'p-1',
                uploaderId: 'u-1',
                fileName: 'spec.pdf',
                mimeType: 'application/pdf',
                sizeBytes: 12,
                status: 'PENDING',
                createdAt: now,
              },
              uploadUrl: 'https://s3.local/bucket/att-1.pdf?sig=put',
              expiresInSeconds: 300,
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.startsWith('https://s3.local/')) {
        return new Response(null, { status: 200 });
      }
      if (url.endsWith('/attachments/att-1/confirm') && init?.method === 'POST') {
        const ready = {
          id: 'att-1',
          workspaceId: 'ws-1',
          pageId: 'p-1',
          uploaderId: 'u-1',
          fileName: 'spec.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 12,
          status: 'READY' as const,
          createdAt: now,
        };
        storedAttachments = [ready];
        return new Response(JSON.stringify({ success: true, data: { attachment: ready } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/workspaces/ws-1/attachments')) {
        return new Response(
          JSON.stringify({ success: true, data: { attachments: storedAttachments } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/attachments/att-1/download')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { downloadUrl: 'https://s3.local/bucket/att-1.pdf?sig=get', expiresInSeconds: 3600 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/attachments/att-1') && init?.method === 'DELETE') {
        storedAttachments = [];
        return new Response(JSON.stringify({ success: true, data: { deletedAttachmentId: 'att-1' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ success: true, data: {} }), { status: 200 });
    });

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={client}>
        <PageAttachmentsPanel workspaceId="ws-1" pageId="p-1" canEdit />
      </QueryClientProvider>,
    );

    const fileInput = screen.getByLabelText('Upload page attachment');
    const pdf = new File(['hello-pdf-data'], 'spec.pdf', { type: 'application/pdf' });
    await user.upload(fileInput, pdf);

    await waitFor(() => {
      expect(screen.getByText('spec.pdf')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Open spec.pdf' }));
    await waitFor(() => {
      expect(openSpy).toHaveBeenCalledWith(
        'https://s3.local/bucket/att-1.pdf?sig=get',
        '_blank',
        'noopener,noreferrer',
      );
    });

    // Switch to VIEWER mode: Download remains visible, Attach & Delete hidden
    rerender(
      <QueryClientProvider client={client}>
        <PageAttachmentsPanel workspaceId="ws-1" pageId="p-1" canEdit={false} />
      </QueryClientProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Attach file' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete spec.pdf' })).not.toBeInTheDocument();

    // Switch back to EDITOR and delete
    rerender(
      <QueryClientProvider client={client}>
        <PageAttachmentsPanel workspaceId="ws-1" pageId="p-1" canEdit />
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Delete spec.pdf' }));
    await waitFor(() => {
      expect(screen.queryByText('spec.pdf')).not.toBeInTheDocument();
    });
  });

  it('uploads an image directly inside ImageBlockNode and binds the authenticated download URL', async () => {
    const user = userEvent.setup();
    const now = new Date().toISOString();
    const onAttachmentUploaded = vi.fn();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/presign')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              attachment: {
                id: 'img-99',
                workspaceId: 'ws-1',
                pageId: 'p-1',
                uploaderId: 'u-1',
                fileName: 'diagram.png',
                mimeType: 'image/png',
                sizeBytes: 8,
                status: 'PENDING',
                createdAt: now,
              },
              uploadUrl: 'https://s3.local/bucket/img-99.png?sig=put',
              expiresInSeconds: 300,
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.startsWith('https://s3.local/')) {
        return new Response(null, { status: 200 });
      }
      if (url.endsWith('/confirm') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              attachment: {
                id: 'img-99',
                workspaceId: 'ws-1',
                pageId: 'p-1',
                uploaderId: 'u-1',
                fileName: 'diagram.png',
                mimeType: 'image/png',
                sizeBytes: 8,
                status: 'READY',
                createdAt: now,
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ success: true, data: {} }), { status: 200 });
    });

    render(
      <WorkSpaceEditor
        workspaceId="ws-1"
        pageId="p-1"
        initialVersion={1}
        initialDocument={{ type: 'doc', content: [{ type: 'image', attrs: { src: '', alt: '' } }] }}
        canEdit
        onSaveDocument={vi.fn(async ({ document }) => ({ version: 2, document }))}
        onReloadLatest={vi.fn()}
        onAttachmentUploaded={onAttachmentUploaded}
      />,
    );

    const fileInput = await screen.findByLabelText('Upload image file');
    const png = new File(['pngbytes'], 'diagram.png', { type: 'image/png' });
    await user.upload(fileInput, png);

    await waitFor(() => {
      expect(onAttachmentUploaded).toHaveBeenCalledTimes(1);
    });

    const renderedImg = await screen.findByRole('img', { name: 'diagram.png' });
    expect(renderedImg).toHaveAttribute('src', '/api/v1/attachments/img-99/download?redirect=true');
  });
});
