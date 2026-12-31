import Image from '@tiptap/extension-image';
import {
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from '@tiptap/react';
import { Image as ImageIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { isSafeEditorUrl } from '../editor.utils';
import { interactiveNodeViewOptions } from './nodeViewHelpers';

function ImageBlockNodeView({ node, editor, updateAttributes }: ReactNodeViewProps) {
  const src = typeof node.attrs.src === 'string' ? node.attrs.src : '';
  const alt = typeof node.attrs.alt === 'string' ? node.attrs.alt : '';
  const caption = typeof node.attrs.caption === 'string' ? node.attrs.caption : '';

  const [isEditing, setIsEditing] = useState(!src && editor.isEditable);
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

  return (
    <NodeViewWrapper
      data-type="image"
      contentEditable={false}
      data-node-control
      className="my-3 rounded-lg border border-line-subtle bg-sidebar/40 p-3"
    >
      {isEditing && editor.isEditable ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <ImageIcon className="h-3.5 w-3.5" />
              Embed Image
            </span>
            <span className="text-[11px] text-ink-tertiary">
              Direct S3 uploads arrive in Phase 5
            </span>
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
