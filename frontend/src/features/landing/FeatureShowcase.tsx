import {
  Blocks,
  Kanban,
  Layers,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';

const features = [
  {
    icon: Blocks,
    title: 'Block-Based Tiptap Editor',
    description:
      '16 structured block types with slash commands, checklists, callouts, toggles, tables, and safe JSON persistence.',
  },
  {
    icon: ShieldCheck,
    title: 'Workspaces & RBAC',
    description:
      'Multi-tenant workspaces enforced independently on the backend across OWNER, ADMIN, EDITOR, and VIEWER roles.',
  },
  {
    icon: Kanban,
    title: 'Database Table & Kanban Views',
    description:
      'Dynamic typed properties (Text, Number, Select, Status, Date, URL) rendered as tables or draggable boards.',
  },
  {
    icon: Layers,
    title: 'Infinite Nested Pages',
    description:
      'Self-referencing PostgreSQL page hierarchies with breadcrumbs, favorites, ordering, and soft-archive recovery.',
  },
  {
    icon: Search,
    title: 'PostgreSQL Full-Text Search',
    description:
      'Weighted tsvector + GIN index search across page titles, content, and database rows scoped strictly by permissions.',
  },
  {
    icon: Users,
    title: 'Real-Time Collaboration',
    description:
      'Threaded page comments, instant notifications, version history snapshots, and Yjs CRDT live presence.',
  },
];

export function FeatureShowcase() {
  return (
    <section id="features" className="border-b border-line-subtle bg-canvas py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
            Platform Modules
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Everything needed for structured knowledge work
          </h2>
          <p className="mt-3 text-base text-ink-secondary">
            Engineered as a modular full-stack platform with real database constraints, optimistic
            concurrency, and accessible design primitives.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card key={feature.title} variant="interactive" className="p-6">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-ink">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  {feature.description}
                </p>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
