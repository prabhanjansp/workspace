import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  confirmPasswordReset,
  fetchActiveSessions,
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  requestPasswordReset,
  revokeOtherSessions,
  revokeSessionById,
  updateMyProfile,
  uploadAvatarFile,
  type UserDto,
} from './auth.api';

export const AUTH_QUERY_KEY = ['auth', 'me'] as const;
export const SESSIONS_QUERY_KEY = ['auth', 'sessions'] as const;

export function useCurrentUser() {
  return useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: fetchCurrentUser,
    retry: false,
  });
}

export function useLoginMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: loginUser,
    onSuccess: (user: UserDto) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, user);
    },
  });
}

export function useRegisterMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: registerUser,
    onSuccess: (user: UserDto) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, user);
    },
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logoutUser,
    onSuccess: () => {
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      queryClient.removeQueries({ queryKey: SESSIONS_QUERY_KEY });
    },
  });
}

export function usePasswordResetRequestMutation() {
  return useMutation({
    mutationFn: requestPasswordReset,
  });
}

export function usePasswordResetConfirmMutation() {
  return useMutation({
    mutationFn: confirmPasswordReset,
  });
}

export function useSessionsQuery() {
  return useQuery({
    queryKey: SESSIONS_QUERY_KEY,
    queryFn: fetchActiveSessions,
  });
}

export function useRevokeSessionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: revokeSessionById,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SESSIONS_QUERY_KEY });
    },
  });
}

export function useRevokeOtherSessionsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: revokeOtherSessions,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SESSIONS_QUERY_KEY });
    },
  });
}

export function useUpdateProfileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateMyProfile,
    onSuccess: (user: UserDto) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, user);
    },
  });
}

export function useUploadAvatarMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: uploadAvatarFile,
    onSuccess: (user: UserDto) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, user);
    },
  });
}
