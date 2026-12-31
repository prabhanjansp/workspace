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
    id: 'preset:terracotta',
    label: 'Terracotta',
    className:
      'bg-gradient-to-r from-[#f4e4dc] via-[#f7f5f0] to-[#e9dfd2] dark:from-[#3c2119] dark:via-[#1b1917] dark:to-[#2a221d]',
  },
  {
    id: 'preset:sand',
    label: 'Warm Sand',
    className:
      'bg-gradient-to-r from-amber-100 via-orange-50 to-stone-100 dark:from-amber-950/60 dark:via-stone-900 dark:to-neutral-900',
  },
  {
    id: 'preset:slate',
    label: 'Warm Stone',
    className:
      'bg-gradient-to-r from-stone-200 via-neutral-100 to-stone-200 dark:from-stone-800 dark:via-neutral-900 dark:to-stone-800',
  },
  {
    id: 'preset:teal',
    label: 'Sage Olive',
    className:
      'bg-gradient-to-r from-[#ddebe4] via-[#f2f4f0] to-[#e6ebe4] dark:from-[#163026] dark:via-[#1b1917] dark:to-[#1e2923]',
  },
  {
    id: 'preset:indigo',
    label: 'Clay & Ash',
    className:
      'bg-gradient-to-r from-[#e7ded8] via-[#f4f0e8] to-[#dfd7ce] dark:from-[#2c2522] dark:via-[#1b1917] dark:to-[#24211e]',
  },
] as const;

export function PageIcon({ icon, className }: { icon: string | null; className?: string }) {
  const match = PAGE_ICONS.find((item) => item.id === icon) ?? PAGE_ICONS[0];
  const Icon = match.Icon;
  return <Icon className={className ?? 'h-4 w-4'} aria-hidden="true" />;
}
