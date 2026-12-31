import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ApiClientError } from '../../lib/api-client';
import { AuthLayout } from './AuthLayout';
import { useRegisterMutation } from './useAuth';

const registerFormSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters')
    .max(120, 'Display name is too long'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long')
    .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), {
      message: 'Include at least one letter and one number',
    }),
});

type RegisterFormValues = z.infer<typeof registerFormSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const registerMutation = useRegisterMutation();
  const destination = (location.state as { from?: string } | null)?.from ?? '/workspace';

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { displayName: '', email: '', password: '' },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    try {
      await registerMutation.mutateAsync(values);
      navigate(destination, { replace: true });
    } catch {
      // Handled below
    }
  };

  const serverError =
    registerMutation.error instanceof ApiClientError
      ? registerMutation.error.message
      : registerMutation.error
        ? 'Unable to register right now'
        : null;

  return (
    <AuthLayout
      title="Create your WorkSpace account"
      subtitle="Start organizing notes, nested pages, and projects."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        </>
      }
    >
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
          label="Full name"
          type="text"
          autoComplete="name"
          placeholder="Ada Lovelace"
          error={errors.displayName?.message}
          {...register('displayName')}
        />

        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="ada@workspace.dev"
          error={errors.email?.message}
          {...register('email')}
        />

        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters with letters & numbers"
          hint="Minimum 8 characters, containing at least 1 letter and 1 number."
          error={errors.password?.message}
          {...register('password')}
        />

        <Button type="submit" className="w-full" isLoading={registerMutation.isPending}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
