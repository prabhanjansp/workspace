import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ApiClientError } from '../../lib/api-client';
import { AuthLayout } from './AuthLayout';
import { usePasswordResetRequestMutation } from './useAuth';

const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

type ForgotValues = z.infer<typeof forgotSchema>;

export function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false);
  const resetMutation = usePasswordResetRequestMutation();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotValues) => {
    try {
      await resetMutation.mutateAsync(values.email);
      setSubmitted(true);
    } catch {
      // Displayed cleanly via resetMutation.error
    }
  };

  const serverError =
    resetMutation.error instanceof ApiClientError
      ? resetMutation.error.message
      : resetMutation.error
        ? 'Unable to send reset email right now'
        : null;

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email and we will send you a single-use reset link."
      footer={
        <Link to="/login" className="font-medium text-accent hover:underline">
          Back to sign in
        </Link>
      }
    >
      {submitted ? (
        <div className="space-y-4 text-center">
          <div
            role="status"
            className="rounded-md border border-status-success/30 bg-status-success/10 p-3.5 text-sm text-status-success"
          >
            If an account exists for that email, a reset link has been sent (valid for 15 minutes).
          </div>
          <p className="text-xs text-ink-tertiary">
            Local development tip: inspect outgoing reset emails at Mailpit (`http://localhost:8025`).
          </p>
          <Button asChild variant="outline" className="w-full">
            <Link to="/login">Return to sign in</Link>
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
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="ada@workspace.dev"
            error={errors.email?.message}
            {...register('email')}
          />
          <Button type="submit" className="w-full" isLoading={resetMutation.isPending}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
