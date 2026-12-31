import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Logo } from '../../components/common/Logo';
import { Button } from '../../components/ui/Button';

const steps = [
  {
    number: '01',
    title: 'Create your workspace',
    description:
      'Set up isolated personal or team workspaces with clean role permissions and invite teammates in seconds.',
  },
  {
    number: '02',
    title: 'Organize your knowledge',
    description:
      'Write rich block documents, nest subpages deeply, attach files via S3, and structure trackers in databases.',
  },
  {
    number: '03',
    title: 'Collaborate and manage projects',
    description:
      'Review threaded comments, restore historical versions, search everything instantly, and track sprints on Kanban boards.',
  },
];

const pillars = [
  'Organized information with self-referencing nested page trees',
  'Flexible Tiptap document editing across 16 semantic block types',
  'Centralized knowledge backed by PostgreSQL ACID transactions',
  'Structured databases with Table & Kanban views and typed properties',
  'Permission-enforced collaboration, comments, real-time Yjs, and full-text search',
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="border-b border-line-subtle bg-canvas py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent-hover dark:text-accent">
            How It Works
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            From scattered notes to a unified operating system
          </h2>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {steps.map((step) => (
            <div key={step.number} className="surface-card p-6">
              <div className="flex items-center justify-between">
                <kbd className="kbd-key">{step.number}</kbd>
                <span className="h-1.5 w-8 rounded-full bg-accent/25" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-ink">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{step.description}</p>
            </div>
          ))}
        </div>

        <div className="surface-card mt-16 overflow-hidden shadow-elevated">
          <div className="artifact-header flex items-center justify-between px-6 py-3">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-accent-route">
              Why WorkSpace · Architecture & Flow
            </span>
            <span className="font-mono text-xs text-ink-tertiary">Docs → Kanban → Teams</span>
          </div>

          <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.05fr_1fr] lg:items-center">
            <div>
              <h3 className="text-2xl font-bold tracking-tight text-ink">
                Engineered for clarity, security, and longevity
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                No fragile shortcuts. Every layer from PostgreSQL constraints to React state
                boundaries and collaborative CRDT rooms is built like a real production SaaS
                platform.
              </p>
              <ul className="mt-6 space-y-3">
                {pillars.map((pillar) => (
                  <li key={pillar} className="flex items-start gap-3 text-sm text-ink">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-accent-route"
                      aria-hidden="true"
                    />
                    <span>{pillar}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="overflow-hidden rounded-xl border border-line-subtle bg-sidebar/60 p-2.5 dark:bg-[#151311]">
              <img
                src="/assets/collaboration-nodes-visual.jpg"
                alt="Diagram showing connected WorkSpace documents, sprint Kanban cards, and team comment threads"
                className="aspect-[16/9] w-full rounded-lg border border-line-subtle object-cover dark:border-[#3f3a34] dark:brightness-[0.9] dark:contrast-[1.04]"
                loading="lazy"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <>
      <section className="border-b border-line-subtle bg-sidebar/50 py-16">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-8">
          <h2 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Ready to build your organized workspace?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base text-ink-secondary">
            Create an account, organize nested pages and Kanban databases, and inspect system health
            across the platform.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
              <Link to="/register">Create Your Account</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link to="/foundation">Inspect System Health</Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className="bg-canvas py-12">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-8 px-4 sm:flex-row sm:items-center sm:px-8">
          <div>
            <Logo />
            <p className="mt-2 text-xs text-ink-tertiary">
              Open-architecture knowledge & productivity platform · Warm Stone & Terracotta Edition
            </p>
          </div>
          <nav aria-label="Footer navigation" className="flex flex-wrap gap-6 text-sm text-ink-secondary">
            <a href="#features" className="hover:text-ink">
              Product
            </a>
            <Link to="/foundation" className="hover:text-ink">
              Documentation & Status
            </Link>
            <a
              href="https://github.com/prabhanjansp/workspace"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink"
            >
              GitHub
            </a>
            <a href="#how-it-works" className="hover:text-ink">
              Privacy
            </a>
            <a href="#how-it-works" className="hover:text-ink">
              Terms
            </a>
            <a href="mailto:hello@workspace.local" className="hover:text-ink">
              Contact
            </a>
          </nav>
        </div>
      </footer>
    </>
  );
}
