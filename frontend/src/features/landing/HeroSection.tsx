import { ArrowRight, CheckSquare, FileText, FolderTree, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

export function HeroSection() {
  return (
    <section className="border-b border-line-subtle bg-canvas py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <Badge variant="accent" className="mb-5">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Phase 0 Foundation · Built for Deep Engineering Craft
          </Badge>

          <h1 className="text-4xl font-bold tracking-tight text-ink sm:text-5xl lg:text-6xl">
            Your knowledge. Your workspace. Your way.
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-ink-secondary sm:text-lg">
            Bring your ideas, notes, tasks and collaboration together in one organized workspace.
            Built with clean architecture, structured databases, and a calm block editor.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
              <Link to="/register">Get Started</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <a href="#features">Explore Features</a>
            </Button>
          </div>
        </div>

        {/* Minimalist Product UI Preview */}
        <div className="mx-auto mt-14 max-w-5xl overflow-hidden rounded-xl border border-line-subtle bg-elevated shadow-elevated">
          <div className="flex items-center justify-between border-b border-line-subtle bg-sidebar px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
              <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
              <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
              <span className="ml-2 font-mono text-xs text-ink-tertiary">
                Engineering HQ / Architecture Spec
              </span>
            </div>
            <Badge variant="success" dot>
              Saved v4
            </Badge>
          </div>

          <div className="grid min-h-[290px] grid-cols-1 md:grid-cols-[230px_1fr]">
            <aside
              aria-label="Workspace sidebar preview"
              className="hidden border-r border-line-subtle bg-sidebar p-4 md:block"
            >
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-tertiary">
                Pages
              </p>
              <ul className="space-y-1.5 text-sm">
                <li className="flex items-center gap-2 rounded-md bg-accent-soft px-2.5 py-1.5 font-medium text-accent">
                  <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Architecture Spec
                </li>
                <li className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-ink-secondary">
                  <FolderTree className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Q1 Product Roadmap
                </li>
                <li className="ml-4 flex items-center gap-2 rounded-md px-2.5 py-1 text-xs text-ink-tertiary">
                  <CheckSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Sprint Kanban Board
                </li>
                <li className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-ink-secondary">
                  <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                  API Contracts
                </li>
              </ul>
            </aside>

            <div className="p-6 sm:p-8">
              <p className="text-xs font-medium text-ink-tertiary">Engineering HQ &rsaquo; Specs</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink">
                System Architecture Overview
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                Structured pages connect seamlessly to relational databases, presigned file
                attachments, and optimistic autosave versioning.
              </p>
              <div className="mt-5 space-y-2.5 rounded-lg border border-line-subtle bg-sidebar/60 p-4">
                <div className="flex items-center gap-2.5 text-sm text-ink">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-accent text-[10px] font-bold text-white">
                    ✓
                  </span>
                  <span>PostgreSQL 16 schema with 17 normalized core tables</span>
                </div>
                <div className="flex items-center gap-2.5 text-sm text-ink">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-accent text-[10px] font-bold text-white">
                    ✓
                  </span>
                  <span>Cookie session auth with RBAC on every API boundary</span>
                </div>
                <div className="flex items-center gap-2.5 text-sm text-ink-secondary">
                  <span className="inline-flex h-4 w-4 rounded border border-line-strong" />
                  <span>Type &ldquo;/&rdquo; anywhere to insert blocks, tables, or callouts</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
