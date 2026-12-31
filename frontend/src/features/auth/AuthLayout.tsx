import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../../components/common/Logo';
import { Card } from '../../components/ui/Card';
import { ThemeToggle } from '../../components/ui/ThemeToggle';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas bg-hero-grid text-ink">
      <header className="flex h-16 items-center justify-between border-b border-line-subtle bg-canvas/90 px-4 backdrop-blur-md sm:px-8">
        <Link to="/" aria-label="Back to WorkSpace Home">
          <Logo />
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-[420px]">
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
            <p className="mt-1.5 text-sm text-ink-secondary">{subtitle}</p>
          </div>

          <Card variant="elevated" className="p-6 sm:p-7">
            {children}
          </Card>

          {footer && <div className="mt-5 text-center text-sm text-ink-secondary">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
