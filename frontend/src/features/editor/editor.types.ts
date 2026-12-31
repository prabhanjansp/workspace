import type { Editor, Range } from '@tiptap/core';

export type SlashBlockCategory = 'Basic' | 'Lists & Code' | 'Structured' | 'Media & Links';

export interface BlockCommandItem {
  id: string;
  label: string;
  description: string;
  shortcut?: string;
  category: SlashBlockCategory;
  keywords: string[];
  execute: (editor: Editor, range?: Range) => void;
}

export interface PaletteColorOption {
  label: string;
  value: string | null;
  swatchClass: string;
}
