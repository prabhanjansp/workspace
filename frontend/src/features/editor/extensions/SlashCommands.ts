import { Extension, type Range } from '@tiptap/core';
import { ReactRenderer } from '@tiptap/react';
import Suggestion, { type SuggestionOptions } from '@tiptap/suggestion';
import type { BlockCommandItem } from '../editor.types';
import { BLOCK_COMMANDS } from '../editor.utils';
import { SlashCommandMenu, type SlashCommandMenuRef } from '../SlashCommandMenu';

/**
 * Registers `/` slash commands across all 16 supported block types using Tiptap's
 * Suggestion plugin with managed Floating UI positioning.
 */
export const SlashCommandsExtension = Extension.create({
  name: 'slashCommands',

  addProseMirrorPlugins() {
    const suggestionConfig: Omit<SuggestionOptions<BlockCommandItem, BlockCommandItem>, 'editor'> = {
      char: '/',
      startOfLine: false,
      allowSpaces: true,
      allowedPrefixes: [' ', '\n'],
      items: ({ query }) => {
        const needle = query.trim().toLowerCase();
        if (!needle) return BLOCK_COMMANDS;
        return BLOCK_COMMANDS.filter(
          (item) =>
            item.label.toLowerCase().includes(needle) ||
            item.keywords.some((kw) => kw.toLowerCase().includes(needle)),
        );
      },
      command: ({ editor, range, props }) => {
        props.execute(editor, range as Range);
      },
      render: () => {
        let component: ReactRenderer<SlashCommandMenuRef> | null = null;
        let unmountPopup: (() => void) | null = null;

        return {
          onStart: (props) => {
            component = new ReactRenderer(SlashCommandMenu, {
              props: {
                items: props.items,
                command: props.command,
              },
              editor: props.editor,
            });
            unmountPopup = props.mount(component.element);
          },
          onUpdate: (props) => {
            component?.updateProps({
              items: props.items,
              command: props.command,
            });
          },
          onKeyDown: (props) => {
            if (props.event.key === 'Escape') {
              unmountPopup?.();
              component?.destroy();
              unmountPopup = null;
              component = null;
              return true;
            }
            return component?.ref?.onKeyDown(props.event) ?? false;
          },
          onExit: () => {
            unmountPopup?.();
            component?.destroy();
            unmountPopup = null;
            component = null;
          },
        };
      },
    };

    return [
      Suggestion({
        editor: this.editor,
        ...suggestionConfig,
      }),
    ];
  },
});
