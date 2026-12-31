import {
  BookOpen,
  CheckSquare,
  Code2,
  Compass,
  FileText,
  Layers,
  Rocket,
  Sparkles,
} from 'lucide-react';

export const PAGE_ICONS = [
  { id: 'file-text', label: 'Document', Icon: FileText },
  { id: 'book', label: 'Notes', Icon: BookOpen },
  { id: 'code', label: 'Engineering', Icon: Code2 },
  { id: 'layers', label: 'Specs', Icon: Layers },
  { id: 'check-square', label: 'Tasks', Icon: CheckSquare },
  { id: 'compass', label: 'Guide', Icon: Compass },
  { id: 'rocket', label: 'Launch', Icon: Rocket },
  { id: 'sparkles', label: 'Ideas', Icon: Sparkles },
] as const;

export const COVER_PRESETS = [
  {
    id: 'preset:slate',
    label: 'Slate',
    className: 'bg-gradient-to-r from-slate-200 via-zinc-100 to-stone-200 dark:from-slate-800 dark:via-zinc-800 dark:to-stone-800',
  },
  {
    id: 'preset:indigo',
    label: 'Indigo',
    className: 'bg-gradient-to-r from-indigo-100 via-blue-50 to-sky-100 dark:from-indigo-950 dark:via-slate-900 dark:to-sky-950',
  },
  {
    id: 'preset:teal',
    label: 'Teal',
    className: 'bg-gradient-to-r from-teal-100 via-emerald-50 to-cyan-100 dark:from-teal-950 dark:via-slate-900 dark:to-cyan-950',
  },
  {
    id: 'preset:sand',
    label: 'Warm Sand',
    className: 'bg-gradient-to-r from-amber-100 via-orange-50 to-stone-100 dark:from-amber-950/60 dark:via-stone-900 dark:to-neutral-900',
  },
] as const;

export function PageIcon({ icon, className }: { icon: string | null; className?: string }) {
  const match = PAGE_ICONS.find((item) => item.id === icon) ?? PAGE_ICONS[0];
  const Icon = match.Icon;
  return <Icon className={className ?? 'h-4 w-4'} aria-hidden="true" />;
}
