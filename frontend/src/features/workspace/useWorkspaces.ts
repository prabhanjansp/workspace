import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceUiStore } from '../../stores/workspace.store';
import {
  acceptWorkspaceInvitation,
  createWorkspace,
  createWorkspaceInvitation,
  deleteWorkspace,
  fetchWorkspaceInvitations,
  fetchWorkspaceMembers,
  fetchWorkspaces,
  removeWorkspaceMember,
  revokeWorkspaceInvitation,
  updateWorkspace,
  updateWorkspaceMemberRole,
  type WorkspaceRole,
} from './workspace.api';

export const WORKSPACES_QUERY_KEY = ['workspaces'] as const;

export function useWorkspacesQuery() {
  return useQuery({
    queryKey: WORKSPACES_QUERY_KEY,
    queryFn: fetchWorkspaces,
  });
}

export function useCreateWorkspaceMutation() {
  const queryClient = useQueryClient();
  const setActiveWorkspaceId = useWorkspaceUiStore((s) => s.setActiveWorkspaceId);

  return useMutation({
    mutationFn: createWorkspace,
    onSuccess: (created) => {
      setActiveWorkspaceId(created.id);
      void queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEY });
    },
  });
}

export function useUpdateWorkspaceMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof updateWorkspace>[1]) =>
      updateWorkspace(workspaceId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEY });
    },
  });
}

export function useDeleteWorkspaceMutation() {
  const queryClient = useQueryClient();
  const setActiveWorkspaceId = useWorkspaceUiStore((s) => s.setActiveWorkspaceId);

  return useMutation({
    mutationFn: deleteWorkspace,
    onSuccess: () => {
      setActiveWorkspaceId(null);
      void queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEY });
    },
  });
}

export function useWorkspaceMembersQuery(workspaceId: string | undefined) {
  return useQuery({
    queryKey: [...WORKSPACES_QUERY_KEY, workspaceId, 'members'],
    queryFn: () => fetchWorkspaceMembers(workspaceId!),
    enabled: Boolean(workspaceId),
  });
}

export function useUpdateMemberRoleMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: WorkspaceRole }) =>
      updateWorkspaceMemberRole(workspaceId, memberId, role),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: [...WORKSPACES_QUERY_KEY, workspaceId, 'members'],
      });
      void queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEY });
    },
  });
}

export function useRemoveMemberMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => removeWorkspaceMember(workspaceId, memberId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: [...WORKSPACES_QUERY_KEY, workspaceId, 'members'],
      });
      void queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEY });
    },
  });
}

export function useWorkspaceInvitationsQuery(
  workspaceId: string | undefined,
  canManage: boolean,
) {
  return useQuery({
    queryKey: [...WORKSPACES_QUERY_KEY, workspaceId, 'invitations'],
    queryFn: () => fetchWorkspaceInvitations(workspaceId!),
    enabled: Boolean(workspaceId) && canManage,
  });
}

export function useCreateInvitationMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { email: string; role: 'ADMIN' | 'EDITOR' | 'VIEWER' }) =>
      createWorkspaceInvitation(workspaceId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: [...WORKSPACES_QUERY_KEY, workspaceId, 'invitations'],
      });
    },
  });
}

export function useRevokeInvitationMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: string) => revokeWorkspaceInvitation(workspaceId, invitationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: [...WORKSPACES_QUERY_KEY, workspaceId, 'invitations'],
      });
    },
  });
}

export function useAcceptInvitationMutation() {
  const queryClient = useQueryClient();
  const setActiveWorkspaceId = useWorkspaceUiStore((s) => s.setActiveWorkspaceId);

  return useMutation({
    mutationFn: acceptWorkspaceInvitation,
    onSuccess: (workspace) => {
      setActiveWorkspaceId(workspace.id);
      void queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEY });
    },
  });
}
