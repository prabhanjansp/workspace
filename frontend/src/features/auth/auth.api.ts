import { ApiClientError, apiFetch } from '../../lib/api-client';

export interface UserDto {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  themePreference: 'light' | 'dark' | 'system';
  createdAt: string;
}

export interface SessionSummaryDto {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  isCurrent: boolean;
  lastActiveAt: string;
  expiresAt: string;
  createdAt: string;
}

export async function fetchCurrentUser(): Promise<UserDto | null> {
  try {
    const data = await apiFetch<{ user: UserDto }>('/users/me');
    return data.user;
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export async function registerUser(payload: {
  email: string;
  password: string;
  displayName: string;
}): Promise<UserDto> {
  const data = await apiFetch<{ user: UserDto }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function loginUser(payload: { email: string; password: string }): Promise<UserDto> {
  const data = await apiFetch<{ user: UserDto }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function logoutUser(): Promise<void> {
  await apiFetch<{ loggedOut: boolean }>('/auth/logout', { method: 'POST' });
}

export async function requestPasswordReset(email: string): Promise<void> {
  await apiFetch<{ accepted: boolean }>('/auth/password-reset/request', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function confirmPasswordReset(payload: {
  token: string;
  newPassword: string;
}): Promise<void> {
  await apiFetch<{ reset: boolean }>('/auth/password-reset/confirm', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchActiveSessions(): Promise<SessionSummaryDto[]> {
  const data = await apiFetch<{ sessions: SessionSummaryDto[] }>('/auth/sessions');
  return data.sessions;
}

export async function revokeSessionById(sessionId: string): Promise<void> {
  await apiFetch<{ revokedSessionId: string }>(`/auth/sessions/${sessionId}`, {
    method: 'DELETE',
  });
}

export async function revokeOtherSessions(): Promise<number> {
  const data = await apiFetch<{ revokedCount: number }>('/auth/sessions', {
    method: 'DELETE',
  });
  return data.revokedCount;
}

export async function updateMyProfile(payload: {
  displayName?: string;
  themePreference?: 'light' | 'dark' | 'system';
  avatarUrl?: string | null;
}): Promise<UserDto> {
  const data = await apiFetch<{ user: UserDto }>('/users/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function uploadAvatarFile(file: File): Promise<UserDto> {
  const presign = await apiFetch<{
    uploadUrl: string;
    objectKey: string;
    expiresInSeconds: number;
  }>('/users/me/avatar/presign', {
    method: 'POST',
    body: JSON.stringify({
      mimeType: file.type,
      sizeBytes: file.size,
    }),
  });

  const uploadRes = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  });

  if (!uploadRes.ok) {
    throw new Error('Failed to upload image file to storage');
  }

  const confirmed = await apiFetch<{ user: UserDto }>('/users/me/avatar/confirm', {
    method: 'POST',
    body: JSON.stringify({ objectKey: presign.objectKey }),
  });

  return confirmed.user;
}
