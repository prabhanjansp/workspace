import { ArrowRight, LogOut, Settings, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Logo } from '../../components/common/Logo';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { useCurrentUser, useLogoutMutation } from '../auth/useAuth';

export function WorkspaceEntryPage() {
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const logoutMutation = useLogoutMutation();

  const handleLogout = async () => {
    await logoutMutation.mutateAsync();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line-subtle bg-canvas">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-8">
          <Link to="/">
            <Logo />
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <Button asChild variant="outline" size="sm" leftIcon={<Settings className="h-3.5 w-3.5" />}>
              <Link to="/settings">Settings</Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              isLoading={logoutMutation.isPending}
              onClick={() => void handleLogout()}
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Badge variant="success" dot>
              Authenticated Session Active
            </Badge>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">
              Welcome, {user?.displayName}
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Signed in as {user?.email}. Your session is secured by an HttpOnly PostgreSQL-backed
              cookie.
            </p>
          </div>
          <Button asChild rightIcon={<ArrowRight className="h-4 w-4" />}>
            <Link to="/settings">Manage Profile &amp; Sessions</Link>
          </Button>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <Card variant="elevated" className="p-6">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-ink">Phase 1 Complete</h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Registration, login, Argon2id password hashing, HttpOnly cookie sessions, password
              reset, profile editing, and multi-session revocation are operational.
            </p>
          </Card>

          <Card className="p-6">
            <Badge variant="accent">Coming Next · Phase 2</Badge>
            <h2 className="mt-3 text-lg font-semibold text-ink">Workspace Management &amp; RBAC</h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Next up: create and switch between personal &amp; team workspaces, invite teammates,
              and enforce OWNER, ADMIN, EDITOR, and VIEWER roles.
            </p>
          </Card>
        </div>
      </main>
    </div>
  );
}
