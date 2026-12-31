import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Laptop, LogOut, Monitor, Shield, Trash2, Upload } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Logo } from '../../components/common/Logo';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { ApiClientError } from '../../lib/api-client';
import { useThemeStore } from '../../stores/theme.store';
import {
  useCurrentUser,
  useLogoutMutation,
  useRevokeOtherSessionsMutation,
  useRevokeSessionMutation,
  useSessionsQuery,
  useUpdateProfileMutation,
  useUploadAvatarMutation,
} from '../auth/useAuth';

const profileSchema = z.object({
  displayName: z.string().trim().min(2, 'Display name must be at least 2 characters').max(120),
  avatarUrl: z
    .string()
    .trim()
    .refine(
      (val) => {
        if (!val) return true;
        if (val.startsWith('/api/v1/users/me/avatar')) return true;
        try {
          const parsed = new URL(val);
          return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'Enter a valid http/https image URL' },
    ),
  themePreference: z.enum(['light', 'dark', 'system']),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export function SettingsPage() {
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const sessionsQuery = useSessionsQuery();
  const updateProfile = useUpdateProfileMutation();
  const uploadAvatar = useUploadAvatarMutation();
  const revokeSession = useRevokeSessionMutation();
  const revokeOtherSessions = useRevokeOtherSessionsMutation();
  const logoutMutation = useLogoutMutation();
  const setTheme = useThemeStore((state) => state.setTheme);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    values: {
      displayName: user?.displayName ?? '',
      avatarUrl: user?.avatarUrl ?? '',
      themePreference: user?.themePreference ?? 'system',
    },
  });

  const onSaveProfile = async (values: ProfileFormValues) => {
    setStatusMessage(null);
    setProfileError(null);
    const shouldSendAvatarUrl =
      values.avatarUrl === ''
        ? null
        : values.avatarUrl.startsWith('/api/v1/users/me/avatar')
          ? undefined
          : values.avatarUrl;

    try {
      const updated = await updateProfile.mutateAsync({
        displayName: values.displayName,
        themePreference: values.themePreference,
        ...(shouldSendAvatarUrl !== undefined ? { avatarUrl: shouldSendAvatarUrl } : {}),
      });

      if (updated.themePreference === 'light' || updated.themePreference === 'dark') {
        setTheme(updated.themePreference);
      }
      setStatusMessage('Profile changes saved.');
    } catch (error) {
      setProfileError(
        error instanceof ApiClientError || error instanceof Error
          ? error.message
          : 'Failed to save profile changes',
      );
    }
  };

  const handleAvatarFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setAvatarError(null);
    setStatusMessage(null);

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setAvatarError('Choose a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Avatar image must be 5 MB or smaller.');
      return;
    }

    try {
      const updated = await uploadAvatar.mutateAsync(file);
      setValue('avatarUrl', updated.avatarUrl ?? '');
      setStatusMessage('Profile picture uploaded to S3 storage.');
    } catch (error) {
      setAvatarError(
        error instanceof ApiClientError || error instanceof Error
          ? error.message
          : 'Failed to upload profile picture',
      );
    }
  };

  const handleLogout = async () => {
    await logoutMutation.mutateAsync();
    navigate('/login', { replace: true });
  };

  const initials = (user?.displayName ?? 'W').slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-sidebar/40 text-ink">
      <header className="border-b border-line-subtle bg-canvas">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-4">
            <Link to="/workspace">
              <Logo />
            </Link>
            <Button asChild variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
              <Link to="/workspace">Back to Workspace</Link>
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleLogout()}
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Account Settings</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage your profile identity, appearance preference, and active device sessions.
          </p>
        </div>

        {/* Profile Settings Card */}
        <Card variant="elevated" className="p-6">
          <h2 className="text-lg font-semibold text-ink">Profile</h2>

          <div className="mt-5 flex flex-wrap items-center gap-5">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.displayName}
                className="h-16 w-16 rounded-full border border-line-subtle object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-accent-soft text-lg font-bold text-accent">
                {initials}
              </div>
            )}

            <div className="space-y-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-line-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-sidebar">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{uploadAvatar.isPending ? 'Uploading...' : 'Upload image (S3)'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => void handleAvatarFileChange(e)}
                />
              </label>
              <p className="text-xs text-ink-tertiary">PNG, JPEG, or WebP up to 5 MB.</p>
              {avatarError && (
                <p role="alert" className="text-xs text-status-danger">
                  {avatarError}
                </p>
              )}
            </div>
          </div>

          <form onSubmit={handleSubmit(onSaveProfile)} className="mt-6 space-y-4" noValidate>
            {profileError && (
              <div
                role="alert"
                className="rounded-md border border-status-danger/30 bg-status-danger/10 px-3.5 py-2 text-sm text-status-danger"
              >
                {profileError}
              </div>
            )}

            {statusMessage && (
              <div
                role="status"
                className="rounded-md border border-status-success/30 bg-status-success/10 px-3.5 py-2 text-sm text-status-success"
              >
                {statusMessage}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Display name"
                error={errors.displayName?.message}
                {...register('displayName')}
              />
              <Input
                label="Email"
                value={user?.email ?? ''}
                disabled
                hint="Email changes are locked in Phase 1."
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Avatar image URL (optional)"
                placeholder="https://..."
                error={errors.avatarUrl?.message}
                {...register('avatarUrl')}
              />
              <div className="space-y-1.5">
                <label
                  htmlFor="themePreference"
                  className="block text-sm font-medium text-ink"
                >
                  Preferred theme
                </label>
                <select
                  id="themePreference"
                  className="flex h-10 w-full rounded-md border border-line-subtle bg-canvas px-3 py-2 text-sm text-ink"
                  {...register('themePreference')}
                >
                  <option value="system">System default</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" isLoading={updateProfile.isPending}>
                Save profile
              </Button>
            </div>
          </form>
        </Card>

        {/* Active Sessions Card */}
        <Card variant="elevated" className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-accent" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-ink">Active Sessions</h2>
            </div>
            {(sessionsQuery.data?.length ?? 0) > 1 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={revokeOtherSessions.isPending}
                onClick={() => void revokeOtherSessions.mutateAsync()}
              >
                Sign out other devices
              </Button>
            )}
          </div>

          <p className="mt-1 text-sm text-ink-secondary">
            Every browser session is stored as a SHA-256 hash in PostgreSQL and can be revoked
            immediately.
          </p>

          <div className="mt-5 space-y-3">
            {sessionsQuery.isLoading && (
              <p className="text-sm text-ink-tertiary">Loading active sessions...</p>
            )}
            {sessionsQuery.data?.map((session) => (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-subtle bg-sidebar/50 p-3.5"
              >
                <div className="flex items-start gap-3">
                  {session.userAgent?.toLowerCase().includes('mobile') ? (
                    <Monitor className="mt-0.5 h-4 w-4 text-ink-secondary" aria-hidden="true" />
                  ) : (
                    <Laptop className="mt-0.5 h-4 w-4 text-ink-secondary" aria-hidden="true" />
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-ink">
                        {session.userAgent ?? 'Browser Session'}
                      </span>
                      {session.isCurrent && <Badge variant="success">Current</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-tertiary">
                      IP: {session.ipAddress ?? 'unknown'} · Last active{' '}
                      {new Date(session.lastActiveAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                {!session.isCurrent && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void revokeSession.mutateAsync(session.id)}
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Revoke
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      </main>
    </div>
  );
}
