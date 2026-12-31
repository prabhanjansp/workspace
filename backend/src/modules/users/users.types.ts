import type { AuthenticatedUser } from '../../types/express.js';

export interface UserDto {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  themePreference: 'light' | 'dark' | 'system';
  createdAt: string;
}

export function toUserDto(user: Pick<
  AuthenticatedUser,
  'id' | 'email' | 'displayName' | 'avatarUrl' | 'themePreference' | 'createdAt' | 'updatedAt'
>): UserDto {
  const normalizedTheme =
    user.themePreference === 'light' || user.themePreference === 'dark'
      ? user.themePreference
      : 'system';

  const resolvedAvatarUrl = user.avatarUrl?.startsWith('s3://')
    ? `/api/v1/users/me/avatar?v=${user.updatedAt.getTime()}`
    : user.avatarUrl;

  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: resolvedAvatarUrl ?? null,
    themePreference: normalizedTheme,
    createdAt: user.createdAt.toISOString(),
  };
}
