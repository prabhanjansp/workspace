import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Mail, Shield, Trash2, UserPlus, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { ApiClientError } from '../../lib/api-client';
import { cn } from '../../lib/cn';
import { useCurrentUser } from '../auth/useAuth';
import {
  useCreateInvitationMutation,
  useDeleteWorkspaceMutation,
  useRemoveMemberMutation,
  useRevokeInvitationMutation,
  useUpdateMemberRoleMutation,
  useUpdateWorkspaceMutation,
  useWorkspaceInvitationsQuery,
  useWorkspaceMembersQuery,
  useWorkspacesQuery,
} from './useWorkspaces';
import type { WorkspaceRole } from './workspace.api';
import { WORKSPACE_ICONS } from './WorkspaceIcon';
import { WorkspaceShell } from './WorkspaceShell';

const settingsFormSchema = z.object({
  name: z.string().trim().min(2, 'Workspace name must be at least 2 characters').max(120),
  description: z.string().trim().max(300),
  icon: z.string(),
  defaultRole: z.enum(['EDITOR', 'VIEWER']),
});

const inviteFormSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  role: z.enum(['ADMIN', 'EDITOR', 'VIEWER']),
});

type SettingsFormValues = z.infer<typeof settingsFormSchema>;
type InviteFormValues = z.infer<typeof inviteFormSchema>;

export function WorkspaceSettingsPage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const navigate = useNavigate();
  const { data: currentUser } = useCurrentUser();
  const { data: workspaces = [] } = useWorkspacesQuery();
  const activeWorkspace = workspaces.find((w) => w.id === workspaceId) ?? null;

  const isOwner = activeWorkspace?.role === 'OWNER';
  const canManage = activeWorkspace?.role === 'OWNER' || activeWorkspace?.role === 'ADMIN';

  const membersQuery = useWorkspaceMembersQuery(activeWorkspace?.id);
  const invitationsQuery = useWorkspaceInvitationsQuery(activeWorkspace?.id, Boolean(canManage));
  const updateWorkspace = useUpdateWorkspaceMutation(workspaceId);
  const deleteWorkspace = useDeleteWorkspaceMutation();
  const updateMemberRole = useUpdateMemberRoleMutation(workspaceId);
  const removeMember = useRemoveMemberMutation(workspaceId);
  const createInvitation = useCreateInvitationMutation(workspaceId);
  const revokeInvitation = useRevokeInvitationMutation(workspaceId);

  const [settingsSaved, setSettingsSaved] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [confirmDeleteName, setConfirmDeleteName] = useState('');

  const settingsForm = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsFormSchema),
    values: {
      name: activeWorkspace?.name ?? '',
      description: activeWorkspace?.settings.description ?? '',
      icon: activeWorkspace?.icon ?? 'compass',
      defaultRole: activeWorkspace?.settings.defaultRole ?? 'EDITOR',
    },
  });

  const inviteForm = useForm<InviteFormValues>({
    resolver: zodResolver(inviteFormSchema),
    defaultValues: { email: '', role: 'EDITOR' },
  });

  const onSaveSettings = async (values: SettingsFormValues) => {
    setSettingsSaved(null);
    setSettingsError(null);
    try {
      await updateWorkspace.mutateAsync({
        name: values.name,
        icon: values.icon,
        settings: {
          defaultRole: values.defaultRole,
          description: values.description,
        },
      });
      setSettingsSaved('Workspace settings updated.');
    } catch (error) {
      setSettingsError(
        error instanceof ApiClientError || error instanceof Error
          ? error.message
          : 'Unable to update workspace',
      );
    }
  };

  const onInviteMember = async (values: InviteFormValues) => {
    setInviteStatus(null);
    setInviteError(null);
    try {
      await createInvitation.mutateAsync(values);
      inviteForm.reset({ email: '', role: 'EDITOR' });
      setInviteStatus(`Invitation sent to ${values.email}.`);
    } catch (error) {
      setInviteError(
        error instanceof ApiClientError || error instanceof Error
          ? error.message
          : 'Unable to send invitation',
      );
    }
  };

  const handleRoleChange = async (memberId: string, role: WorkspaceRole) => {
    setMemberError(null);
    try {
      await updateMemberRole.mutateAsync({ memberId, role });
    } catch (error) {
      setMemberError(
        error instanceof ApiClientError || error instanceof Error
          ? error.message
          : 'Unable to update role',
      );
    }
  };

  const handleRemoveMember = async (memberId: string, isSelf: boolean) => {
    setMemberError(null);
    try {
      await removeMember.mutateAsync(memberId);
      if (isSelf) {
        navigate('/workspace', { replace: true });
      }
    } catch (error) {
      setMemberError(
        error instanceof ApiClientError || error instanceof Error
          ? error.message
          : 'Unable to remove member',
      );
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!activeWorkspace || confirmDeleteName !== activeWorkspace.name) return;
    await deleteWorkspace.mutateAsync(activeWorkspace.id);
    navigate('/workspace', { replace: true });
  };

  const selectedIcon = settingsForm.watch('icon');

  return (
    <WorkspaceShell
      workspaces={workspaces}
      activeWorkspace={activeWorkspace}
      pageTitle={activeWorkspace ? `${activeWorkspace.name} · Settings` : 'Workspace Settings'}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        {!activeWorkspace ? (
          <Card className="p-6 text-sm text-ink-secondary">
            Workspace not found or you do not have access to view it.
          </Card>
        ) : (
          <>
            {/* General Workspace Settings */}
            <Card variant="elevated" className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-bold text-ink">Workspace Settings</h1>
                  <p className="mt-1 text-sm text-ink-secondary">
                    {canManage
                      ? 'Update workspace identity, icon, and default member settings.'
                      : 'Read-only view. Only workspace Admins and Owners can change settings.'}
                  </p>
                </div>
                <Badge variant="accent">{activeWorkspace.role}</Badge>
              </div>

              <form
                onSubmit={settingsForm.handleSubmit(onSaveSettings)}
                className="mt-5 space-y-4"
                noValidate
              >
                {settingsError && (
                  <div
                    role="alert"
                    className="rounded-md border border-status-danger/30 bg-status-danger/10 px-3.5 py-2 text-sm text-status-danger"
                  >
                    {settingsError}
                  </div>
                )}
                {settingsSaved && (
                  <div
                    role="status"
                    className="rounded-md border border-status-success/30 bg-status-success/10 px-3.5 py-2 text-sm text-status-success"
                  >
                    {settingsSaved}
                  </div>
                )}

                <div>
                  <span className="mb-1.5 block text-sm font-medium text-ink">Icon</span>
                  <div className="flex gap-2">
                    {WORKSPACE_ICONS.map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        disabled={!canManage}
                        aria-label={label}
                        onClick={() => settingsForm.setValue('icon', id)}
                        className={cn(
                          'flex h-9 w-9 items-center justify-center rounded-md border transition-colors disabled:opacity-50',
                          selectedIcon === id
                            ? 'border-accent bg-accent-soft text-accent'
                            : 'border-line-subtle bg-canvas text-ink-secondary',
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Workspace name"
                    disabled={!canManage}
                    error={settingsForm.formState.errors.name?.message}
                    {...settingsForm.register('name')}
                  />
                  <div className="space-y-1.5">
                    <label
                      htmlFor="defaultRole"
                      className="block text-sm font-medium text-ink"
                    >
                      Default role for new collaborators
                    </label>
                    <select
                      id="defaultRole"
                      disabled={!canManage}
                      className="flex h-10 w-full rounded-md border border-line-subtle bg-canvas px-3 py-2 text-sm text-ink disabled:opacity-50"
                      {...settingsForm.register('defaultRole')}
                    >
                      <option value="EDITOR">Editor</option>
                      <option value="VIEWER">Viewer</option>
                    </select>
                  </div>
                </div>

                <Input
                  label="Description"
                  disabled={!canManage}
                  error={settingsForm.formState.errors.description?.message}
                  {...settingsForm.register('description')}
                />

                {canManage && (
                  <div className="flex justify-end">
                    <Button type="submit" isLoading={updateWorkspace.isPending}>
                      Save workspace settings
                    </Button>
                  </div>
                )}
              </form>
            </Card>

            {/* Invite Members (ADMIN+) */}
            {canManage && (
              <Card variant="elevated" className="p-6">
                <div className="flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-accent" aria-hidden="true" />
                  <h2 className="text-lg font-semibold text-ink">Invite Members</h2>
                </div>
                <p className="mt-1 text-sm text-ink-secondary">
                  Send a single-use invitation link (visible in Mailpit at `http://localhost:8025`
                  during local dev).
                </p>

                <form
                  onSubmit={inviteForm.handleSubmit(onInviteMember)}
                  className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
                  noValidate
                >
                  <div className="flex-1">
                    <Input
                      label="Teammate email"
                      type="email"
                      placeholder="grace@workspace.dev"
                      error={inviteForm.formState.errors.email?.message}
                      {...inviteForm.register('email')}
                    />
                  </div>
                  <div className="w-full sm:w-40 space-y-1.5">
                    <label
                      htmlFor="invite-role"
                      className="block text-sm font-medium text-ink"
                    >
                      Role
                    </label>
                    <select
                      id="invite-role"
                      className="flex h-10 w-full rounded-md border border-line-subtle bg-canvas px-3 py-2 text-sm text-ink"
                      {...inviteForm.register('role')}
                    >
                      <option value="ADMIN">ADMIN</option>
                      <option value="EDITOR">EDITOR</option>
                      <option value="VIEWER">VIEWER</option>
                    </select>
                  </div>
                  <Button type="submit" isLoading={createInvitation.isPending}>
                    Send invite
                  </Button>
                </form>

                {inviteError && (
                  <p role="alert" className="mt-3 text-sm text-status-danger">
                    {inviteError}
                  </p>
                )}
                {inviteStatus && (
                  <p role="status" className="mt-3 text-sm text-status-success">
                    {inviteStatus}
                  </p>
                )}

                {(invitationsQuery.data?.length ?? 0) > 0 && (
                  <div className="mt-5 space-y-2 border-t border-line-subtle pt-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-ink-tertiary">
                      Pending Invitations
                    </p>
                    {invitationsQuery.data?.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between gap-3 rounded-md border border-line-subtle bg-sidebar/50 px-3.5 py-2 text-sm"
                      >
                        <div className="flex items-center gap-2.5">
                          <Mail className="h-4 w-4 text-ink-tertiary" aria-hidden="true" />
                          <span className="font-medium text-ink">{inv.email}</span>
                          <Badge variant="neutral">{inv.role}</Badge>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void revokeInvitation.mutateAsync(inv.id)}
                          leftIcon={<XCircle className="h-3.5 w-3.5" />}
                        >
                          Revoke
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}

            {/* Members & Roles List */}
            <Card variant="elevated" className="p-6">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-accent" aria-hidden="true" />
                <h2 className="text-lg font-semibold text-ink">Members &amp; Permissions</h2>
              </div>

              {memberError && (
                <div
                  role="alert"
                  className="mt-3 rounded-md border border-status-danger/30 bg-status-danger/10 px-3.5 py-2 text-sm text-status-danger"
                >
                  {memberError}
                </div>
              )}

              <div className="mt-4 divide-y divide-line-subtle rounded-lg border border-line-subtle">
                {membersQuery.isLoading && (
                  <p className="p-4 text-sm text-ink-tertiary">Loading members...</p>
                )}
                {membersQuery.data?.map((member) => {
                  const isSelf = member.userId === currentUser?.id;
                  const canEditRole =
                    canManage && (isOwner || member.role !== 'OWNER');
                  const canRemove = isSelf || (canManage && (isOwner || member.role !== 'OWNER'));

                  return (
                    <div
                      key={member.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-ink">{member.displayName}</span>
                          {isSelf && <Badge variant="accent">You</Badge>}
                        </div>
                        <p className="text-xs text-ink-tertiary">{member.email}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        {canEditRole ? (
                          <select
                            aria-label={`Role for ${member.displayName}`}
                            value={member.role}
                            onChange={(e) =>
                              void handleRoleChange(member.id, e.target.value as WorkspaceRole)
                            }
                            className="h-8 rounded-md border border-line-subtle bg-canvas px-2 text-xs font-medium text-ink"
                          >
                            {isOwner && <option value="OWNER">OWNER</option>}
                            <option value="ADMIN">ADMIN</option>
                            <option value="EDITOR">EDITOR</option>
                            <option value="VIEWER">VIEWER</option>
                          </select>
                        ) : (
                          <Badge variant="neutral">{member.role}</Badge>
                        )}

                        {canRemove && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleRemoveMember(member.id, isSelf)}
                            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                          >
                            {isSelf ? 'Leave' : 'Remove'}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Danger Zone (OWNER only) */}
            {isOwner && (
              <Card className="border-status-danger/40 p-6">
                <div className="flex items-center gap-2 text-status-danger">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  <h2 className="text-base font-semibold">Danger Zone</h2>
                </div>
                <p className="mt-1 text-sm text-ink-secondary">
                  Deleting <strong>{activeWorkspace.name}</strong> permanently removes all member
                  associations, invitations, and pages. Type the workspace name to confirm.
                </p>
                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <Input
                      label={`Type "${activeWorkspace.name}" to confirm`}
                      value={confirmDeleteName}
                      onChange={(e) => setConfirmDeleteName(e.target.value)}
                      placeholder={activeWorkspace.name}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="danger"
                    disabled={confirmDeleteName !== activeWorkspace.name}
                    isLoading={deleteWorkspace.isPending}
                    onClick={() => void handleDeleteWorkspace()}
                  >
                    Delete workspace
                  </Button>
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}
