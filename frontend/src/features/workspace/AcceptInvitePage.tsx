import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { ApiClientError } from '../../lib/api-client';
import { AuthLayout } from '../auth/AuthLayout';
import { useCurrentUser } from '../auth/useAuth';
import { useAcceptInvitationMutation } from './useWorkspaces';

export function AcceptInvitePage() {
  const { token = '' } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { data: user, isLoading } = useCurrentUser();
  const acceptMutation = useAcceptInvitationMutation();

  const handleAccept = async () => {
    try {
      const joined = await acceptMutation.mutateAsync(token);
      navigate(`/workspace/${joined.id}`, { replace: true });
    } catch {
      // Displayed below
    }
  };

  const serverError =
    acceptMutation.error instanceof ApiClientError
      ? acceptMutation.error.message
      : acceptMutation.error
        ? 'Unable to accept invitation'
        : null;

  return (
    <AuthLayout
      title="Workspace Invitation"
      subtitle="Join your teammates in WorkSpace."
      footer={
        <Link to="/" className="font-medium text-accent hover:underline">
          Back to home
        </Link>
      }
    >
      {isLoading ? (
        <p className="text-center text-sm text-ink-secondary">Checking session...</p>
      ) : !user ? (
        <div className="space-y-4 text-center">
          <p className="text-sm text-ink-secondary">
            Sign in or create an account with the invited email address to accept this invitation.
          </p>
          <div className="flex flex-col gap-2">
            <Button asChild className="w-full">
              <Link to="/login" state={{ from: `/invite/${token}` }}>
                Sign in to accept
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link to="/register" state={{ from: `/invite/${token}` }}>
                Create account
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-accent-soft text-accent">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-sm text-ink-secondary">
            Signed in as <strong className="text-ink">{user.email}</strong>. Click below to join
            the workspace.
          </p>

          {serverError && (
            <div
              role="alert"
              className="rounded-md border border-status-danger/30 bg-status-danger/10 px-3.5 py-2.5 text-sm text-status-danger"
            >
              {serverError}
            </div>
          )}

          <Button
            type="button"
            className="w-full"
            isLoading={acceptMutation.isPending}
            onClick={() => void handleAccept()}
            rightIcon={<ArrowRight className="h-4 w-4" />}
          >
            Accept invitation
          </Button>
        </div>
      )}
    </AuthLayout>
  );
}
