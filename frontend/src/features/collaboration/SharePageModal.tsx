import { Check, Copy, Globe, Lock, Users, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { cn } from '../../lib/cn';
import { useWorkspaceMembersQuery } from '../workspace/useWorkspaces';
import type { PageVisibility } from './collaboration.api';
import {
  usePageShareQuery,
  useRemovePageShareMemberMutation,
  useUpdatePageVisibilityMutation,
  useUpsertPageShareMemberMutation,
} from './useCollaboration';

interface SharePageModalProps {
  workspaceId: string;
  pageId: string;
  canManageShare: boolean;
  isOpen: boolean;
  onClose: () => void;
}

const VISIBILITY_OPTIONS: Array<{
  id: PageVisibility;
  label: string;
  desc: string;
  icon: typeof Globe;
}> = [
  {
    id: 'WORKSPACE',
    label: 'Workspace',
    desc: 'Anyone inside this workspace can view (and edit per workspace role).',
    icon: Users,
  },
  {
    id: 'RESTRICTED',
    label: 'Restricted',
    desc: 'Private to page creator, workspace owner, and invited members below.',
    icon: Lock,
  },
  {
    id: 'PUBLIC_READ',
    label: 'Public web link',
    desc: 'Anyone with the public read link can view read-only without signing in.',
    icon: Globe,
  },
];

export function SharePageModal({
  workspaceId,
  pageId,
  canManageShare,
  isOpen,
  onClose,
}: SharePageModalProps) {
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRole, setSelectedRole] = useState<'VIEWER' | 'EDITOR' | 'ADMIN'>('EDITOR');
  const [copied, setCopied] = useState(false);

  const shareQuery = usePageShareQuery(pageId, isOpen);
  const membersQuery = useWorkspaceMembersQuery(isOpen ? workspaceId : undefined);
  const updateVisibility = useUpdatePageVisibilityMutation(workspaceId, pageId);
  const upsertMember = useUpsertPageShareMemberMutation(workspaceId, pageId);
  const removeMember = useRemovePageShareMemberMutation(workspaceId, pageId);

  if (!isOpen) return null;

  const share = shareQuery.data;
  const members = membersQuery.data ?? [];
  const existingPermUserIds = new Set((share?.permissions ?? []).map((p) => p.userId));
  const candidateMembers = members.filter((m) => !existingPermUserIds.has(m.userId));

  const publicUrl =
    typeof window !== 'undefined' && share
      ? `${window.location.origin}${share.publicPath}`
      : share?.publicPath ?? '';

  const handleCopy = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) return;
    await upsertMember.mutateAsync({ userId: selectedUserId, role: selectedRole });
    setSelectedUserId('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-page-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs"
    >
      <Card className="w-full max-w-lg border border-line-subtle bg-canvas p-6 shadow-md">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="share-page-title" className="text-lg font-semibold text-ink">
            Share &amp; Access Control
          </h2>
          <button
            type="button"
            aria-label="Close sharing dialog"
            onClick={onClose}
            className="rounded p-1 text-ink-secondary hover:bg-surface-hover hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {shareQuery.isLoading || !share ? (
          <div className="py-6 text-sm text-ink-secondary">Loading sharing settings...</div>
        ) : (
          <div className="space-y-5">
            {/* Visibility selector */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-tertiary">
                Page visibility
              </p>
              <div className="space-y-1.5">
                {VISIBILITY_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = share.visibility === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!canManageShare || updateVisibility.isPending}
                      onClick={() => updateVisibility.mutate(opt.id)}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-60',
                        active
                          ? 'border-accent bg-accent-soft/40'
                          : 'border-line-subtle hover:border-line-strong',
                      )}
                    >
                      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', active ? 'text-accent' : 'text-ink-tertiary')} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-ink">{opt.label}</span>
                          {active && <Badge variant="accent">Active</Badge>}
                        </div>
                        <p className="mt-0.5 text-xs text-ink-secondary">{opt.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {share.visibility === 'PUBLIC_READ' && (
              <div className="rounded-lg border border-accent/30 bg-accent-soft/30 p-3">
                <p className="text-xs font-medium text-ink">Public read-only URL</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    aria-label="Public page URL"
                    value={publicUrl}
                    className="w-full rounded border border-line-subtle bg-canvas px-2.5 py-1 text-xs text-ink"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleCopy()}
                    leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  >
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>
            )}

            {/* Explicit Collaborators */}
            <div className="space-y-2.5 border-t border-line-subtle pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-tertiary">
                Invited collaborators (ACL overrides)
              </p>

              {canManageShare && candidateMembers.length > 0 && (
                <form onSubmit={(e) => void handleAddMember(e)} className="flex flex-wrap gap-2">
                  <select
                    aria-label="Select workspace member"
                    value={selectedUserId}
                    onChange={(e) => setSelectedUserId(e.target.value)}
                    className="min-w-[160px] flex-1 rounded-md border border-line-subtle bg-canvas px-2.5 py-1.5 text-xs text-ink"
                  >
                    <option value="">Choose team member...</option>
                    {candidateMembers.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.displayName} ({m.email})
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Permission level"
                    value={selectedRole}
                    onChange={(e) =>
                      setSelectedRole(e.target.value as 'VIEWER' | 'EDITOR' | 'ADMIN')
                    }
                    className="rounded-md border border-line-subtle bg-canvas px-2 py-1.5 text-xs text-ink"
                  >
                    <option value="VIEWER">Viewer</option>
                    <option value="EDITOR">Editor</option>
                    <option value="ADMIN">Admin</option>
                  </select>

                  <Button type="submit" size="sm" disabled={!selectedUserId || upsertMember.isPending}>
                    Share
                  </Button>
                </form>
              )}

              {share.permissions.length === 0 ? (
                <p className="text-xs text-ink-tertiary">No individual collaborator overrides added.</p>
              ) : (
                <ul className="space-y-1.5">
                  {share.permissions.map((perm) => (
                    <li
                      key={perm.id}
                      className="flex items-center justify-between rounded-md border border-line-subtle px-3 py-1.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{perm.displayName}</p>
                        <p className="truncate text-[11px] text-ink-tertiary">{perm.email}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="neutral">{perm.role}</Badge>
                        {canManageShare && (
                          <button
                            type="button"
                            aria-label={`Revoke ${perm.displayName}`}
                            onClick={() => removeMember.mutate(perm.userId)}
                            className="rounded p-1 text-ink-tertiary hover:bg-surface-hover hover:text-status-danger"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
