import { CheckCircle2, MessageSquare, Reply, RotateCcw, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import { useCurrentUser } from '../auth/useAuth';
import type { CommentDto } from './collaboration.api';
import {
  useCreateCommentMutation,
  useDeleteCommentMutation,
  usePageCommentsQuery,
  useUpdateCommentMutation,
} from './useCollaboration';

interface CommentsPanelProps {
  workspaceId: string;
  pageId: string;
  canResolveOthers: boolean;
  isAdmin: boolean;
}

export function CommentsPanel({
  workspaceId,
  pageId,
  canResolveOthers,
  isAdmin,
}: CommentsPanelProps) {
  const { data: currentUser } = useCurrentUser();
  const [newCommentBody, setNewCommentBody] = useState('');
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');

  const commentsQuery = usePageCommentsQuery(pageId, true);
  const createComment = useCreateCommentMutation(workspaceId, pageId);
  const updateComment = useUpdateCommentMutation(workspaceId, pageId);
  const deleteComment = useDeleteCommentMutation(workspaceId, pageId);

  const handleSubmitRoot = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newCommentBody.trim();
    if (!trimmed) return;
    await createComment.mutateAsync({ body: trimmed });
    setNewCommentBody('');
  };

  const handleSubmitReply = async (e: FormEvent, parentId: string) => {
    e.preventDefault();
    const trimmed = replyBody.trim();
    if (!trimmed) return;
    await createComment.mutateAsync({ body: trimmed, parentCommentId: parentId });
    setReplyBody('');
    setReplyingToId(null);
  };

  const renderComment = (comment: CommentDto, isReply = false) => {
    const isAuthor = currentUser?.id === comment.author?.id;
    const canResolve = isAuthor || canResolveOthers;
    const canDelete = isAuthor || isAdmin;

    return (
      <div
        key={comment.id}
        className={cn(
          'rounded-lg border border-line-subtle bg-canvas p-3',
          isReply && 'ml-5 border-l-2 border-l-accent/40 bg-surface-elevated',
          comment.isResolved && !isReply && 'opacity-70',
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-ink">
              {comment.author?.displayName ?? 'Deleted user'}
            </p>
            <p className="text-[10px] text-ink-tertiary">
              {new Date(comment.createdAt).toLocaleString()}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {!isReply && comment.isResolved && <Badge variant="success">Resolved</Badge>}
            {!isReply && canResolve && (
              <button
                type="button"
                aria-label={comment.isResolved ? 'Reopen thread' : 'Resolve thread'}
                onClick={() =>
                  updateComment.mutate({
                    commentId: comment.id,
                    isResolved: !comment.isResolved,
                  })
                }
                className="rounded p-1 text-ink-tertiary hover:bg-surface-hover hover:text-ink"
                title={comment.isResolved ? 'Reopen comment thread' : 'Resolve comment thread'}
              >
                {comment.isResolved ? (
                  <RotateCcw className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                aria-label="Delete comment"
                onClick={() => deleteComment.mutate(comment.id)}
                className="rounded p-1 text-ink-tertiary hover:bg-surface-hover hover:text-status-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <p className="mt-2 whitespace-pre-wrap text-xs text-ink">{comment.body}</p>

        {!isReply && (
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setReplyingToId(replyingToId === comment.id ? null : comment.id);
                setReplyBody('');
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-secondary hover:text-ink"
            >
              <Reply className="h-3 w-3" />
              Reply
            </button>
          </div>
        )}

        {comment.replies.length > 0 && (
          <div className="mt-2.5 space-y-2">
            {comment.replies.map((reply) => renderComment(reply, true))}
          </div>
        )}

        {replyingToId === comment.id && (
          <form onSubmit={(e) => void handleSubmitReply(e, comment.id)} className="mt-2.5 space-y-2">
            <textarea
              rows={2}
              aria-label="Reply text"
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              placeholder="Write a reply... (use @Name to mention)"
              className="w-full rounded-md border border-line-subtle bg-canvas px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
            />
            <div className="flex justify-end gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setReplyingToId(null)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={createComment.isPending}>
                Send reply
              </Button>
            </div>
          </form>
        )}
      </div>
    );
  };

  const comments = commentsQuery.data ?? [];

  return (
    <div className="space-y-4">
      <form onSubmit={(e) => void handleSubmitRoot(e)} className="space-y-2">
        <textarea
          rows={3}
          aria-label="New comment"
          value={newCommentBody}
          onChange={(e) => setNewCommentBody(e.target.value)}
          placeholder="Add a comment or @mention a teammate..."
          className="w-full rounded-lg border border-line-subtle bg-canvas p-2.5 text-xs text-ink focus:border-accent focus:outline-none"
        />
        <div className="flex justify-end">
          <Button type="submit" size="sm" isLoading={createComment.isPending}>
            Post comment
          </Button>
        </div>
      </form>

      {commentsQuery.isLoading ? (
        <p className="text-xs text-ink-tertiary">Loading comments...</p>
      ) : comments.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line-subtle p-5 text-center">
          <MessageSquare className="mx-auto h-5 w-5 text-ink-tertiary" aria-hidden="true" />
          <p className="mt-2 text-xs text-ink-secondary">
            No comments yet. Start a discussion above.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">{comments.map((c) => renderComment(c, false))}</div>
      )}
    </div>
  );
}
