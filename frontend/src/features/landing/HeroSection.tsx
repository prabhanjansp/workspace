import {
  ArrowRight,
  CheckSquare,
  Command,
  FileText,
  FolderTree,
  Kanban,
  Search,
  Sparkles,
  Table2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

const heroHighlights = [
  '16 structured block types with /slash commands',
  'Nested PostgreSQL page trees & S3 file covers',
  'Real-time Yjs CRDT co-editing & Table/Kanban views',
];

export function HeroSection() {
  return (
    <section className="relative overflow-hidden border-b border-line-subtle bg-canvas bg-hero-grid py-14 sm:py-20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(194,89,52,0.09),transparent_70%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(222,115,78,0.11),transparent_70%)]"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <Badge variant="accent" className="mb-5">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              WorkSpace Platform · Unified Knowledge & Execution
            </Badge>

            <h1 className="text-4xl font-bold tracking-tight text-ink sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]">
              Your knowledge. Your workspace. Your way.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              Bring your ideas, structured documents, relational databases, and real-time team
              collaboration together inside one calm editorial workspace.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
                <Link to="/register">Get Started</Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <a href="#preview">Try Interactive Sandbox</a>
              </Button>
              <a
                href="#features"
                className="px-2 py-1.5 text-sm font-medium text-ink-secondary transition-colors hover:text-ink"
              >
                Explore Features
              </a>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line-subtle pt-5 text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <kbd className="kbd-key">
                  <Command className="mr-0.5 inline h-3 w-3" aria-hidden="true" />K
                </kbd>
                Instant full-text search
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="kbd-key">/</kbd>
                Block & database insertion
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="kbd-key">Ctrl+S</kbd>
                Optimistic versioned saves
              </span>
            </div>
          </div>

          {/* Bespoke Editorial Hero Visual Card */}
          <div className="animate-fade-in">
            <div className="surface-card overflow-hidden shadow-elevated">
              <div className="artifact-header flex items-center justify-between px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                    Workspace Topology
                  </span>
                </div>
                <span className="font-mono text-[11px] text-ink-tertiary">Docs · Tables · Teams</span>
              </div>
              <div className="bg-sidebar/60 p-3 dark:bg-[#151311]">
                <div className="overflow-hidden rounded-lg border border-line-subtle bg-[#f7f5f0] shadow-xs dark:border-[#3f3a34]">
                  <img
                    src="/assets/hero-studio-illustration.jpg"
                    alt="WorkSpace editorial illustration depicting connected pages, nested blocks, structured database tables, and collaborative routes"
                    className="aspect-[4/3] w-full object-cover dark:brightness-[0.9] dark:contrast-[1.04]"
                    loading="eager"
                  />
                </div>
              </div>
              <div className="border-t border-line-subtle bg-elevated px-4 py-3">
                <ul className="space-y-1.5 text-xs text-ink-secondary">
                  {heroHighlights.map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-route"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width Interactive Workspace Mockup Showcase */}
        <div className="surface-card mx-auto mt-14 overflow-hidden shadow-elevated">
          <div className="artifact-header flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-accent/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-status-warning/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-accent-route/70" />
              <span className="ml-2 font-mono text-xs text-ink-secondary">
                Engineering HQ / Architecture Spec
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="hidden items-center -space-x-1.5 sm:flex" aria-hidden="true">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-elevated bg-accent text-[10px] font-semibold text-accent-foreground">
                  AL
                </span>
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-elevated bg-accent-route text-[10px] font-semibold text-white">
                  GM
                </span>
              </div>
              <Badge variant="route" dot>
                2 Live Editors
              </Badge>
              <Badge variant="success" dot>
                Saved v14
              </Badge>
            </div>
          </div>

          <div className="grid min-h-[340px] grid-cols-1 md:grid-cols-[240px_1fr]">
            <aside
              aria-label="Workspace sidebar preview"
              className="hidden border-r border-line-subtle bg-sidebar p-4 md:block"
            >
              <div className="mb-4 flex items-center justify-between rounded-md border border-line-subtle bg-elevated px-2.5 py-1.5 text-xs text-ink-tertiary">
                <span className="inline-flex items-center gap-1.5">
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  Quick search
                </span>
                <kbd className="kbd-key">⌘K</kbd>
              </div>
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-tertiary">
                Workspace Tree
              </p>
              <ul className="space-y-1 text-sm">
                <li className="flex items-center gap-2 rounded-md bg-accent-soft px-2.5 py-1.5 font-medium text-accent-hover dark:text-accent">
                  <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Architecture Spec
                </li>
                <li className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-ink-secondary">
                  <FolderTree className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Q1 Product Roadmap
                </li>
                <li className="ml-4 flex items-center gap-2 rounded-md px-2.5 py-1 text-xs text-ink-tertiary">
                  <Kanban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Sprint Kanban Board
                </li>
                <li className="ml-4 flex items-center gap-2 rounded-md px-2.5 py-1 text-xs text-ink-tertiary">
                  <Table2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Release Milestones DB
                </li>
                <li className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-ink-secondary">
                  <CheckSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                  API & Security Audit
                </li>
              </ul>
            </aside>

            <div className="flex flex-col bg-elevated">
              <div className="relative h-24 w-full overflow-hidden border-b border-line-subtle sm:h-28">
                <img
                  src="/assets/cover-warm-terracotta.jpg"
                  alt="Warm terracotta and sandstone editorial workspace page cover"
                  className="h-full w-full object-cover dark:brightness-[0.78] dark:contrast-[1.06]"
                  loading="eager"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-elevated/40 to-transparent dark:from-elevated/85"
                />
              </div>

              <div className="p-5 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-xs font-medium text-ink-tertiary">
                    Engineering HQ &rsaquo; Specs &rsaquo; Architecture
                  </p>
                  <Badge variant="neutral">RBAC Protected</Badge>
                </div>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink">
                  System Architecture Overview
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  Structured rich-text documents connect seamlessly to relational Table & Kanban
                  databases, presigned S3 attachments, and real-time Yjs document sync.
                </p>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2.5 rounded-lg border border-line-subtle bg-sidebar/60 p-3.5">
                    <div className="flex items-center gap-2.5 text-xs font-medium text-ink sm:text-sm">
                      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-accent text-[10px] font-bold text-accent-foreground">
                        ✓
                      </span>
                      <span>PostgreSQL 16 + Prisma ACID transactions</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs font-medium text-ink sm:text-sm">
                      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-accent text-[10px] font-bold text-accent-foreground">
                        ✓
                      </span>
                      <span>HTTP-only cookie sessions & role guards</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs text-ink-secondary sm:text-sm">
                      <span className="inline-flex h-4 w-4 shrink-0 rounded border border-line-strong bg-canvas" />
                      <span>Weighted GIN full-text search index</span>
                    </div>
                  </div>

                  <div className="rounded-lg border border-line-subtle bg-canvas/80 p-3.5">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent-route">
                      / Command Palette Ready
                    </p>
                    <div className="mt-2 space-y-1.5 text-xs text-ink-secondary">
                      <div className="flex items-center justify-between rounded bg-elevated px-2.5 py-1.5 border border-line-subtle">
                        <span className="font-medium text-ink">Callout Block</span>
                        <kbd className="kbd-key">/callout</kbd>
                      </div>
                      <div className="flex items-center justify-between rounded px-2.5 py-1">
                        <span>Database Table View</span>
                        <kbd className="kbd-key">/table</kbd>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
