import Image from '@tiptap/extension-image';
import {
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from '@tiptap/react';
import { Image as ImageIcon, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { ApiClientError } from '../../../lib/api-client';
import {
  ALLOWED_IMAGE_UPLOAD_MIMES,
  uploadWorkspaceAttachment,
} from '../../attachments/attachments.api';
import { useEditorUploadTarget } from '../EditorUploadContext';
import { isSafeEditorUrl } from '../editor.utils';
import { interactiveNodeViewOptions } from './nodeViewHelpers';

function ImageBlockNodeView({ node, editor, updateAttributes }: ReactNodeViewProps) {
  const uploadTarget = useEditorUploadTarget();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const src = typeof node.attrs.src === 'string' ? node.attrs.src : '';
  const alt = typeof node.attrs.alt === 'string' ? node.attrs.alt : '';
  const caption = typeof node.attrs.caption === 'string' ? node.attrs.caption : '';

  const [isEditing, setIsEditing] = useState(!src && editor.isEditable);
  const [isUploading, setIsUploading] = useState(false);
  const [srcDraft, setSrcDraft] = useState(src);
  const [altDraft, setAltDraft] = useState(alt);
  const [captionDraft, setCaptionDraft] = useState(caption);
  const [error, setError] = useState<string | null>(null);

  const handleApply = () => {
    const trimmed = srcDraft.trim();
    if (!isSafeEditorUrl(trimmed, true)) {
      setError('Enter a valid http://, https://, or relative image path');
      return;
    }
    setError(null);
    updateAttributes({
      src: trimmed,
      alt: altDraft.trim() || 'Embedded image',
      caption: captionDraft.trim(),
    });
    setIsEditing(false);
  };

  const handleUploadFile = async (file: File | undefined) => {
    if (!file || !uploadTarget) return;
    setError(null);
    setIsUploading(true);
    try {
      const { attachment, stableUrl } = await uploadWorkspaceAttachment({
        workspaceId: uploadTarget.workspaceId,
        pageId: uploadTarget.pageId,
        file,
      });
      uploadTarget.onAttachmentUploaded?.();
      updateAttributes({
        src: stableUrl,
        alt: altDraft.trim() || attachment.fileName,
        caption: captionDraft.trim(),
      });
      setSrcDraft(stableUrl);
      setIsEditing(false);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to upload image to object storage',
      );
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <NodeViewWrapper
      data-type="image"
      contentEditable={false}
      data-node-control
      className="my-3 rounded-lg border border-line-subtle bg-sidebar/40 p-3"
    >
      {isEditing && editor.isEditable ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <ImageIcon className="h-3.5 w-3.5" />
              Embed or Upload Image
            </span>
            {uploadTarget && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  aria-label="Upload image file"
                  accept={ALLOWED_IMAGE_UPLOAD_MIMES.join(',')}
                  className="sr-only"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    void handleUploadFile(selected);
                    e.target.value = '';
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  isLoading={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                >
                  Upload image file
                </Button>
              </>
            )}
          </div>
          <input
            aria-label="Image URL"
            value={srcDraft}
            onChange={(e) => setSrcDraft(e.target.value)}
            placeholder="https://images.unsplash.com/..."
            className="h-8 w-full rounded-md border border-line-subtle bg-canvas px-2.5 text-xs text-ink"
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              aria-label="Image alt text"
              value={altDraft}
              onChange={(e) => setAltDraft(e.target.value)}
              placeholder="Alt description"
              className="h-8 rounded-md border border-line-subtle bg-canvas px-2.5 text-xs text-ink"
            />
            <input
              aria-label="Image caption"
              value={captionDraft}
              onChange={(e) => setCaptionDraft(e.target.value)}
              placeholder="Caption (optional)"
              className="h-8 rounded-md border border-line-subtle bg-canvas px-2.5 text-xs text-ink"
            />
          </div>
          {error && <p className="text-xs text-status-danger">{error}</p>}
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" onClick={handleApply}>
              Embed image
            </Button>
            {src && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setIsEditing(false)}
              >
                Cancel
              </Button>
            )}
          </div>
        </div>
      ) : (
        <figure className="space-y-2">
          {src && isSafeEditorUrl(src, true) ? (
            <img
              src={src}
              alt={alt || 'Embedded image'}
              className="max-h-96 w-full rounded-md object-contain bg-canvas"
            />
          ) : (
            <div className="flex h-28 items-center justify-center rounded-md border border-dashed border-line-default text-xs text-ink-tertiary">
              No image URL configured
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <figcaption className="text-xs text-ink-secondary">{caption || alt}</figcaption>
            {editor.isEditable && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSrcDraft(src);
                  setAltDraft(alt);
                  setCaptionDraft(caption);
                  setIsEditing(true);
                }}
              >
                Edit image
              </Button>
            )}
          </div>
        </figure>
      )}
    </NodeViewWrapper>
  );
}

export const ImageBlockNode = Image.extend({
  draggable: true,

  addAttributes() {
    return {
      ...this.parent?.(),
      caption: { default: '' },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageBlockNodeView, interactiveNodeViewOptions);
  },
});
