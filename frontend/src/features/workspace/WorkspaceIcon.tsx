import { BookOpen, Code2, Compass, Layers, Rocket } from 'lucide-react';

export const WORKSPACE_ICONS = [
  { id: 'compass', label: 'Compass', Icon: Compass },
  { id: 'layers', label: 'Layers', Icon: Layers },
  { id: 'rocket', label: 'Rocket', Icon: Rocket },
  { id: 'book', label: 'Knowledge', Icon: BookOpen },
  { id: 'code', label: 'Engineering', Icon: Code2 },
] as const;

export function WorkspaceIcon({ icon, className }: { icon: string | null; className?: string }) {
  const match = WORKSPACE_ICONS.find((item) => item.id === icon) ?? WORKSPACE_ICONS[0];
  const Icon = match.Icon;
  return <Icon className={className ?? 'h-4 w-4'} aria-hidden="true" />;
}
