import { ArrowLeft, Database, RefreshCw, Server } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Logo } from '../../components/common/Logo';
import { useHealthQuery } from '../../components/common/SystemStatusPill';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ThemeToggle } from '../../components/ui/ThemeToggle';

export function FoundationStatusPage() {
  const { data, isLoading, isError, error, refetch, isFetching } = useHealthQuery();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line-subtle bg-canvas">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-8">
          <Link to="/">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
              <Link to="/">Back to Landing</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Badge variant="accent">Live Platform Diagnostics</Badge>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              System Architecture & Health Diagnostics
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Verifies live communication between React (TanStack Query), Express (/api/v1/health),
              and PostgreSQL (Prisma).
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            isLoading={isFetching}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh Check
          </Button>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          <Card variant="elevated">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                <Server className="h-4 w-4 text-accent" aria-hidden="true" />
                Backend API (/api/v1/health)
              </span>
              {isLoading ? (
                <Badge variant="neutral">Checking</Badge>
              ) : isError ? (
                <Badge variant="warning">Offline</Badge>
              ) : (
                <Badge variant={data?.status === 'ok' ? 'success' : 'warning'}>
                  {data?.status.toUpperCase()}
                </Badge>
              )}
            </div>
            <p className="mt-3 text-sm text-ink-secondary">
              {isError
                ? `Backend server not running locally (${error instanceof Error ? error.message : 'unreachable'}). Start it with npm run dev:backend.`
                : data
                  ? `Environment: ${data.environment} · Uptime: ${data.uptimeSeconds}s`
                  : 'Waiting for response...'}
            </p>
          </Card>

          <Card variant="elevated">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                <Database className="h-4 w-4 text-accent-route" aria-hidden="true" />
                PostgreSQL 16 (Prisma)
              </span>
              <Badge
                variant={
                  data?.database.status === 'connected'
                    ? 'success'
                    : data?.database.status === 'not_configured'
                      ? 'neutral'
                      : 'warning'
                }
              >
                {data?.database.status ?? 'unknown'}
              </Badge>
            </div>
            <p className="mt-3 text-sm text-ink-secondary">
              {data?.database.latencyMs != null
                ? `Query SELECT 1 latency: ${data.database.latencyMs} ms`
                : 'Start Docker Compose Postgres and set DATABASE_URL in .env to enable live queries.'}
            </p>
          </Card>
        </div>
      </main>
    </div>
  );
}
