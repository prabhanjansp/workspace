import {
  Blocks,
  Kanban,
  Layers,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';

const features = [
  {
    icon: Blocks,
    category: 'Block Engine',
    shortcut: '/',
    title: 'Block-Based Tiptap Editor',
    description:
      '16 structured block types with slash commands, checklists, callouts, toggles, tables, and deterministic JSON persistence.',
  },
  {
    icon: ShieldCheck,
    category: 'Security & RBAC',
    shortcut: 'HTTPOnly',
    title: 'Workspaces & RBAC',
    description:
      'Multi-tenant workspaces enforced independently on every backend route across OWNER, ADMIN, EDITOR, and VIEWER roles.',
  },
  {
    icon: Kanban,
    category: 'Structured Views',
    shortcut: 'Table / Board',
    title: 'Database Table & Kanban Views',
    description:
      'Dynamic typed properties (Text, Number, Select, Status, Date, URL) rendered cleanly as filterable tables or sprint boards.',
  },
  {
    icon: Layers,
    category: 'Hierarchy',
    shortcut: 'Tree CTE',
    title: 'Infinite Nested Pages',
    description:
      'Self-referencing PostgreSQL page trees with live breadcrumbs, favorite pins, cover presets, and soft-archive recovery.',
  },
  {
    icon: Search,
    category: 'Discovery',
    shortcut: '⌘K',
    title: 'PostgreSQL Full-Text Search',
    description:
      'Weighted tsvector + GIN index search across page titles, body blocks, and database rows scoped strictly by member access.',
  },
  {
    icon: Users,
    category: 'Live Sync',
    shortcut: 'Yjs CRDT',
    title: 'Real-Time Collaboration',
    description:
      'Threaded page comments, instant Socket.IO notifications, version history snapshots, and multi-cursor live editing.',
  },
];

export function FeatureShowcase() {
  return (
    <section id="features" className="border-b border-line-subtle bg-canvas py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent-hover dark:text-accent">
              Platform Modules
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              Everything needed for structured knowledge work
            </h2>
            <p className="mt-3 text-base text-ink-secondary">
              Engineered as a modular full-stack platform with relational constraints, optimistic
              concurrency control, and accessible warm editorial UI primitives.
            </p>
          </div>
          <Badge variant="neutral" className="w-fit font-mono">
            6 Core Modules · Production Ready
          </Badge>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card
                key={feature.title}
                variant="interactive"
                className="flex flex-col justify-between p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent-hover dark:text-accent">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <kbd className="kbd-key">{feature.shortcut}</kbd>
                  </div>
                  <p className="mt-4 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-tertiary">
                    {feature.category}
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-ink">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {feature.description}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
