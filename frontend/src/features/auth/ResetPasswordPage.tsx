import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ApiClientError } from '../../lib/api-client';
import { AuthLayout } from './AuthLayout';
import { usePasswordResetConfirmMutation } from './useAuth';

const resetSchema = z
  .object({
    token: z.string().trim().min(16, 'Valid reset token is required'),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), {
        message: 'Include at least one letter and one number',
      }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

type ResetValues = z.infer<typeof resetSchema>;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [completed, setCompleted] = useState(false);
  const confirmMutation = usePasswordResetConfirmMutation();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: {
      token: searchParams.get('token') ?? '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (values: ResetValues) => {
    try {
      await confirmMutation.mutateAsync({
        token: values.token,
        newPassword: values.newPassword,
      });
      setCompleted(true);
    } catch {
      // Displayed via confirmMutation.error
    }
  };

  const serverError =
    confirmMutation.error instanceof ApiClientError
      ? confirmMutation.error.message
      : confirmMutation.error
        ? 'Failed to reset password'
        : null;

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Confirming a new password signs out all active sessions for safety."
      footer={
        <Link to="/login" className="font-medium text-accent hover:underline">
          Back to sign in
        </Link>
      }
    >
      {completed ? (
        <div className="space-y-4 text-center">
          <div
            role="status"
            className="rounded-md border border-status-success/30 bg-status-success/10 p-3.5 text-sm text-status-success"
          >
            Your password has been updated and older sessions have been revoked.
          </div>
          <Button asChild className="w-full">
            <Link to="/login">Sign in with new password</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError && (
            <div
              role="alert"
              className="rounded-md border border-status-danger/30 bg-status-danger/10 px-3.5 py-2.5 text-sm text-status-danger"
            >
              {serverError}
            </div>
          )}

          <Input
            label="Reset token"
            type="text"
            placeholder="Paste reset token from email"
            error={errors.token?.message}
            {...register('token')}
          />

          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            error={errors.newPassword?.message}
            {...register('newPassword')}
          />

          <Input
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            placeholder="Repeat new password"
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />

          <Button type="submit" className="w-full" isLoading={confirmMutation.isPending}>
            Update password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
