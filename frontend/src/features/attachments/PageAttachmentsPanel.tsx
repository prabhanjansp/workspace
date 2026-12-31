import { ExternalLink, FileText, Image as ImageIcon, Paperclip, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ApiClientError } from '../../lib/api-client';
import {
  ALLOWED_FILE_ACCEPT,
  formatAttachmentSize,
  getAttachmentDownloadUrl,
  type AttachmentDto,
} from './attachments.api';
import {
  useDeleteAttachmentMutation,
  usePageAttachmentsQuery,
  useUploadAttachmentMutation,
} from './useAttachments';

interface PageAttachmentsPanelProps {
  workspaceId: string;
  pageId: string;
  canEdit: boolean;
}

export function PageAttachmentsPanel({
  workspaceId,
  pageId,
  canEdit,
}: PageAttachmentsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const attachmentsQuery = usePageAttachmentsQuery(workspaceId, pageId);
  const uploadMutation = useUploadAttachmentMutation(workspaceId, pageId);
  const deleteMutation = useDeleteAttachmentMutation(workspaceId, pageId);

  const attachments = attachmentsQuery.data ?? [];

  const handleFilePicked = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      await uploadMutation.mutateAsync(file);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to upload attachment. Check object storage availability.',
      );
    }
  };

  const handleOpenAttachment = async (attachment: AttachmentDto) => {
    setError(null);
    try {
      const { downloadUrl } = await getAttachmentDownloadUrl(attachment.id);
      window.open(downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to generate download link');
    }
  };

  return (
    <Card className="border-line-subtle bg-sidebar/30 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-tertiary">
            Page Attachments
          </h2>
          <Badge variant="neutral">{attachments.length}</Badge>
        </div>

        {canEdit && (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              aria-label="Upload page attachment"
              accept={ALLOWED_FILE_ACCEPT}
              className="sr-only"
              onChange={(e) => {
                const selected = e.target.files?.[0];
                void handleFilePicked(selected);
                e.target.value = '';
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={uploadMutation.isPending}
              onClick={() => fileInputRef.current?.click()}
              leftIcon={<Upload className="h-3.5 w-3.5" />}
            >
              Attach file
            </Button>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-md border border-status-danger/30 bg-status-danger/10 px-3 py-2 text-xs text-status-danger"
        >
          {error}
        </div>
      )}

      {attachmentsQuery.isLoading ? (
        <p className="mt-3 text-xs text-ink-tertiary">Loading attachments...</p>
      ) : attachments.length === 0 ? (
        <p className="mt-3 text-xs text-ink-tertiary">
          No files attached yet. Upload images, PDFs, or spreadsheets up to 25 MB.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line-subtle rounded-lg border border-line-subtle bg-canvas">
          {attachments.map((item) => {
            const isImage = item.mimeType.startsWith('image/');
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
                    {isImage ? (
                      <ImageIcon className="h-4 w-4" />
                    ) : (
                      <FileText className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{item.fileName}</p>
                    <p className="text-[11px] text-ink-tertiary">
                      {item.mimeType} · {formatAttachmentSize(item.sizeBytes)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Open ${item.fileName}`}
                    onClick={() => void handleOpenAttachment(item)}
                    leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
                  >
                    Download
                  </Button>
                  {canEdit && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Delete ${item.fileName}`}
                      onClick={() => void deleteMutation.mutateAsync(item.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-status-danger" />
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
