import { Check, FileText, Kanban, Table2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';

type PreviewTab = 'document' | 'table' | 'kanban';
type KanbanStatus = 'To Do' | 'In Progress' | 'Done';

interface DemoTask {
  id: string;
  title: string;
  owner: string;
  priority: 'High' | 'Medium';
  status: KanbanStatus;
}

const initialChecklist = [
  { id: 'c1', label: 'Initialize modular Express + TypeScript backend', done: true },
  { id: 'c2', label: 'Design 17-table PostgreSQL & Prisma schema', done: true },
  { id: 'c3', label: 'Explore interactive blocks, tables, and Kanban preview', done: false },
];

const initialTasks: DemoTask[] = [
  { id: 't1', title: 'Cookie session auth & Argon2id', owner: 'Ada', priority: 'High', status: 'To Do' },
  { id: 't2', title: 'Nested page tree API', owner: 'Grace', priority: 'Medium', status: 'In Progress' },
  { id: 't3', title: 'Design tokens & animated map route', owner: 'Linus', priority: 'High', status: 'Done' },
];

export function InteractivePreview() {
  const [activeTab, setActiveTab] = useState<PreviewTab>('document');
  const [checklist, setChecklist] = useState(initialChecklist);
  const [tasks, setTasks] = useState<DemoTask[]>(initialTasks);
  const [statusFilter, setStatusFilter] = useState<'All' | KanbanStatus>('All');

  const toggleChecklist = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item)),
    );
  };

  const cycleTaskStatus = (id: string) => {
    const order: KanbanStatus[] = ['To Do', 'In Progress', 'Done'];
    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== id) return task;
        const nextStatus = order[(order.indexOf(task.status) + 1) % order.length]!;
        return { ...task, status: nextStatus };
      }),
    );
  };

  const filteredTasks =
    statusFilter === 'All' ? tasks : tasks.filter((task) => task.status === statusFilter);

  return (
    <section id="preview" className="border-b border-line-subtle bg-sidebar/40 py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <Badge variant="neutral" className="mb-3">
              Interactive Preview Sandbox
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              One workspace, three ways to view your work
            </h2>
            <p className="mt-2 max-w-2xl text-base text-ink-secondary">
              Switch between structured blocks, relational database tables, and Kanban workflows.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Product preview views"
            className="inline-flex rounded-lg border border-line-subtle bg-canvas p-1"
          >
            {(
              [
                { id: 'document', label: 'Document', icon: FileText },
                { id: 'table', label: 'Table', icon: Table2 },
                { id: 'kanban', label: 'Kanban', icon: Kanban },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                    selected ? 'bg-accent text-accent-foreground' : 'text-ink-secondary hover:text-ink',
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="surface-card mt-8 overflow-hidden shadow-elevated">
          <div className="artifact-header flex flex-wrap items-center justify-between gap-2 px-5 py-3">
            <span className="font-mono text-xs font-medium text-ink-secondary">
              Workspace Sandbox · Interactive Mode
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-tertiary">
              Current view: <strong className="font-semibold text-ink">{activeTab}</strong>
            </span>
          </div>

          <div className="p-5 sm:p-7">
            {activeTab === 'document' && (
              <div className="mx-auto max-w-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-line-subtle pb-3">
                  <h3 className="text-xl font-bold text-ink">Release Launch Checklist</h3>
                  <Badge variant="accent">
                    {checklist.filter((item) => item.done).length}/{checklist.length} Done
                  </Badge>
                </div>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  Click any checklist item below to test interactive state. Tiptap persists every
                  block with debounced autosave and optimistic version checks.
                </p>
                <div className="space-y-2">
                  {checklist.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleChecklist(item.id)}
                      className="flex w-full items-center gap-3 rounded-md border border-line-subtle bg-sidebar/50 px-3.5 py-2.5 text-left text-sm transition-colors hover:border-line-strong"
                    >
                      <span
                        className={cn(
                          'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                          item.done
                            ? 'border-accent bg-accent text-accent-foreground'
                            : 'border-line-strong bg-canvas',
                        )}
                      >
                        {item.done && <Check className="h-3 w-3" aria-hidden="true" />}
                      </span>
                      <span className={cn(item.done ? 'text-ink-tertiary line-through' : 'text-ink')}>
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

          {activeTab === 'table' && (
            <div>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-ink">Engineering Roadmap Database</h3>
                <div className="flex items-center gap-1.5">
                  {(['All', 'To Do', 'In Progress', 'Done'] as const).map((status) => (
                    <Button
                      key={status}
                      type="button"
                      size="sm"
                      variant={statusFilter === status ? 'primary' : 'outline'}
                      onClick={() => setStatusFilter(status)}
                    >
                      {status}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-line-subtle">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line-subtle bg-sidebar text-xs uppercase text-ink-tertiary">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Deliverable</th>
                      <th className="px-4 py-2.5 font-semibold">Owner</th>
                      <th className="px-4 py-2.5 font-semibold">Priority</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {filteredTasks.map((task) => (
                      <tr key={task.id} className="hover:bg-sidebar/50">
                        <td className="px-4 py-3 font-medium text-ink">{task.title}</td>
                        <td className="px-4 py-3 text-ink-secondary">{task.owner}</td>
                        <td className="px-4 py-3">
                          <Badge variant={task.priority === 'High' ? 'warning' : 'neutral'}>
                            {task.priority}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              task.status === 'Done'
                                ? 'success'
                                : task.status === 'In Progress'
                                  ? 'accent'
                                  : 'neutral'
                            }
                          >
                            {task.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'kanban' && (
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-ink">Sprint Kanban Board</h3>
                <span className="text-xs text-ink-tertiary">
                  Click any card to advance its status column
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {(['To Do', 'In Progress', 'Done'] as const).map((column) => {
                  const columnTasks = tasks.filter((t) => t.status === column);
                  return (
                    <div
                      key={column}
                      className="rounded-lg border border-line-subtle bg-sidebar/70 p-3"
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                          {column}
                        </span>
                        <Badge variant="neutral">{columnTasks.length}</Badge>
                      </div>
                      <div className="space-y-2.5">
                        {columnTasks.map((task) => (
                          <button
                            key={task.id}
                            type="button"
                            onClick={() => cycleTaskStatus(task.id)}
                            className="w-full rounded-md border border-line-subtle bg-canvas p-3 text-left shadow-xs transition-colors hover:border-accent"
                          >
                            <p className="text-sm font-medium text-ink">{task.title}</p>
                            <div className="mt-2 flex items-center justify-between text-xs text-ink-tertiary">
                              <span>{task.owner}</span>
                              <span>{task.priority}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
    </section>
  );
}
