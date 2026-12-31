import { Node, mergeAttributes } from '@tiptap/core';
import {
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from '@tiptap/react';
import { Bookmark, ExternalLink, Link2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { isSafeEditorUrl } from '../editor.utils';
import { interactiveNodeViewOptions } from './nodeViewHelpers';

interface UrlCardEditorProps extends ReactNodeViewProps {
  variant: 'bookmark' | 'linkCard';
}

function UrlCardNodeView({ node, editor, updateAttributes, variant }: UrlCardEditorProps) {
  const savedUrl = typeof node.attrs.url === 'string' ? node.attrs.url : '';
  const savedTitle = typeof node.attrs.title === 'string' ? node.attrs.title : '';
  const savedDescription =
    typeof node.attrs.description === 'string' ? node.attrs.description : '';

  const [isEditing, setIsEditing] = useState(!savedUrl && editor.isEditable);
  const [urlDraft, setUrlDraft] = useState(savedUrl);
  const [titleDraft, setTitleDraft] = useState(savedTitle);
  const [descDraft, setDescDraft] = useState(savedDescription);
  const [error, setError] = useState<string | null>(null);

  const isBookmark = variant === 'bookmark';

  const handleApply = () => {
    const trimmedUrl = urlDraft.trim();
    if (!isSafeEditorUrl(trimmedUrl, true)) {
      setError('Enter a valid http://, https://, or relative / URL');
      return;
    }
    setError(null);
    updateAttributes({
      url: trimmedUrl,
      title: titleDraft.trim() || trimmedUrl,
      ...(isBookmark ? { description: descDraft.trim() } : {}),
    });
    setIsEditing(false);
  };

  let hostnameLabel = '';
  if (savedUrl) {
    try {
      hostnameLabel = savedUrl.startsWith('/') ? 'Internal Link' : new URL(savedUrl).hostname;
    } catch {
      hostnameLabel = savedUrl;
    }
  }

  return (
    <NodeViewWrapper
      data-type={variant}
      contentEditable={false}
      data-node-control
      className="my-2 rounded-lg border border-line-subtle bg-sidebar/50 p-3"
    >
      {isEditing && editor.isEditable ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink-secondary">
            {isBookmark ? <Bookmark className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
            <span>{isBookmark ? 'Configure Web Bookmark' : 'Configure Link Block'}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              aria-label={isBookmark ? 'Bookmark URL' : 'Link URL'}
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="https://example.com"
              className="h-8 rounded-md border border-line-subtle bg-canvas px-2.5 text-xs text-ink"
            />
            <input
              aria-label={isBookmark ? 'Bookmark title' : 'Link title'}
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              placeholder="Title (optional)"
              className="h-8 rounded-md border border-line-subtle bg-canvas px-2.5 text-xs text-ink"
            />
          </div>
          {isBookmark && (
            <input
              aria-label="Bookmark description"
              value={descDraft}
              onChange={(e) => setDescDraft(e.target.value)}
              placeholder="Short summary..."
              className="h-8 w-full rounded-md border border-line-subtle bg-canvas px-2.5 text-xs text-ink"
            />
          )}
          {error && <p className="text-xs text-status-danger">{error}</p>}
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" onClick={handleApply}>
              Apply
            </Button>
            {savedUrl && (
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
        <div className="flex items-center justify-between gap-3">
          <a
            href={isSafeEditorUrl(savedUrl, true) ? savedUrl : '#'}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-w-0 flex-1 items-start gap-2.5 no-underline"
          >
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
              {isBookmark ? <Bookmark className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">
                {savedTitle || savedUrl || (isBookmark ? 'Empty bookmark' : 'Empty link')}
              </p>
              {isBookmark && savedDescription && (
                <p className="mt-0.5 line-clamp-2 text-xs text-ink-secondary">{savedDescription}</p>
              )}
              {hostnameLabel && (
                <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-ink-tertiary">
                  <span>{hostnameLabel}</span>
                  <ExternalLink className="h-3 w-3" />
                </p>
              )}
            </div>
          </a>
          {editor.isEditable && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setUrlDraft(savedUrl);
                setTitleDraft(savedTitle);
                setDescDraft(savedDescription);
                setIsEditing(true);
              }}
            >
              Edit
            </Button>
          )}
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const BookmarkNode = Node.create({
  name: 'bookmark',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      url: { default: '' },
      title: { default: '' },
      description: { default: '' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="bookmark"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'bookmark' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(
      (props) => <UrlCardNodeView {...props} variant="bookmark" />,
      interactiveNodeViewOptions,
    );
  },
});

export const LinkCardNode = Node.create({
  name: 'linkCard',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      url: { default: '' },
      title: { default: '' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="linkCard"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'linkCard' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(
      (props) => <UrlCardNodeView {...props} variant="linkCard" />,
      interactiveNodeViewOptions,
    );
  },
});
