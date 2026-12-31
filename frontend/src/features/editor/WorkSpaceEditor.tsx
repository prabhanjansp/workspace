import { Placeholder } from '@tiptap/extensions';
import Highlight from '@tiptap/extension-highlight';
import { TableKit } from '@tiptap/extension-table';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import { BackgroundColor, Color, TextStyle } from '@tiptap/extension-text-style';
import { EditorContent, useEditor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import { GripVertical } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ApiClientError } from '../../lib/api-client';
import type { TiptapDocumentJson } from '../pages/pages.api';
import { EditorToolbar, type EditorSaveState } from './EditorToolbar';
import {
  isSafeEditorUrl,
  moveTopLevelBlock,
} from './editor.utils';
import { BlockIdExtension } from './extensions/BlockIdExtension';
import { BookmarkNode, LinkCardNode } from './extensions/BookmarkNode';
import { CalloutNode } from './extensions/CalloutNode';
import { ImageBlockNode } from './extensions/ImageBlockNode';
import { SlashCommandsExtension } from './extensions/SlashCommands';
import { ToggleNode } from './extensions/ToggleNode';
import { InlineFormattingControls } from './InlineSelectionBar';

interface WorkSpaceEditorProps {
  pageId: string;
  initialVersion: number;
  initialDocument: TiptapDocumentJson;
  canEdit: boolean;
  onSaveDocument: (payload: {
    expectedVersion: number;
    document: TiptapDocumentJson;
  }) => Promise<{ version: number; document: TiptapDocumentJson }>;
  onReloadLatest: () => void;
}

const DEFAULT_EMPTY_DOC: TiptapDocumentJson = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

export function WorkSpaceEditor({
  pageId,
  initialVersion,
  initialDocument,
  canEdit,
  onSaveDocument,
  onReloadLatest,
}: WorkSpaceEditorProps) {
  const versionRef = useRef<number>(initialVersion);
  const loadedPageIdRef = useRef<string>(pageId);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorWrapperRef = useRef<HTMLDivElement | null>(null);
  const draggingBlockIdxRef = useRef<number | null>(null);

  const [displayVersion, setDisplayVersion] = useState(initialVersion);
  const [saveState, setSaveState] = useState<EditorSaveState>('saved');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [hoveredBlockIndex, setHoveredBlockIndex] = useState<number | null>(null);
  const [gripTopOffset, setGripTopOffset] = useState<number>(0);

  const clearAutosaveTimer = () => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  };

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: 'https',
          isAllowedUri: (url) => isSafeEditorUrl(url, true),
        },
      }),
      Placeholder.configure({
        placeholder: ({ node }) =>
          node.type.name === 'heading'
            ? 'Heading'
            : "Type '/' for commands or start writing...",
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit.configure({
        table: { resizable: true },
      }),
      TextStyle,
      Color,
      BackgroundColor,
      Highlight.configure({ multicolor: true }),
      ImageBlockNode.configure({ allowBase64: false }),
      BlockIdExtension,
      CalloutNode,
      ToggleNode,
      BookmarkNode,
      LinkCardNode,
      SlashCommandsExtension,
    ],
    [],
  );

  const editor = useEditor(
    {
      editable: canEdit,
      content: initialDocument?.content?.length ? initialDocument : DEFAULT_EMPTY_DOC,
      extensions,
    },
    [],
  );

  const performSave = useCallback(async () => {
    if (!editor || !canEdit) return;
    clearAutosaveTimer();

    const json = editor.getJSON() as TiptapDocumentJson;
    setSaveState('saving');
    setErrorBanner(null);

    try {
      const saved = await onSaveDocument({
        expectedVersion: versionRef.current,
        document: json,
      });
      versionRef.current = saved.version;
      setDisplayVersion(saved.version);
      setSaveState('saved');
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 409) {
        setSaveState('conflict');
        setErrorBanner(
          'This page was updated elsewhere. Reload the latest version before saving new changes.',
        );
      } else {
        setSaveState('error');
        setErrorBanner(error instanceof Error ? error.message : 'Unable to save page content');
      }
    }
  }, [canEdit, editor, onSaveDocument]);

  // Reset editor content only when navigating to a different page
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    clearAutosaveTimer();

    if (loadedPageIdRef.current !== pageId) {
      loadedPageIdRef.current = pageId;
      versionRef.current = initialVersion;
      setDisplayVersion(initialVersion);
      setSaveState('saved');
      setErrorBanner(null);
      editor.commands.setContent(
        initialDocument?.content?.length ? initialDocument : DEFAULT_EMPTY_DOC,
        { emitUpdate: false },
      );
    }
  }, [editor, initialDocument, initialVersion, pageId]);

  // Sync permission toggle without resetting unsaved edits unnecessarily
  useEffect(() => {
    if (editor && !editor.isDestroyed) {
      editor.setEditable(canEdit);
    }
  }, [canEdit, editor]);

  // Track edits -> mark dirty + schedule debounced save
  useEffect(() => {
    if (!editor || !canEdit) return;

    const onUpdate = () => {
      setSaveState('dirty');
      setErrorBanner(null);
      clearAutosaveTimer();
      autosaveTimerRef.current = setTimeout(() => {
        void performSave();
      }, 1200);
    };

    editor.on('update', onUpdate);
    return () => {
      editor.off('update', onUpdate);
      clearAutosaveTimer();
    };
  }, [canEdit, editor, performSave]);

  // Cmd/Ctrl+S immediate save shortcut inside editor container
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void performSave();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [performSave]);

  const updateHoveredBlockFromPointer = (clientY: number) => {
    if (!editor || !editorWrapperRef.current) return;
    const proseMirror = editorWrapperRef.current.querySelector('.ProseMirror');
    if (!proseMirror) return;

    const children = Array.from(proseMirror.children) as HTMLElement[];
    const containerRect = editorWrapperRef.current.getBoundingClientRect();

    for (let i = 0; i < children.length; i++) {
      const rect = children[i]!.getBoundingClientRect();
      if (clientY >= rect.top - 4 && clientY <= rect.bottom + 4) {
        setHoveredBlockIndex(i);
        setGripTopOffset(Math.max(0, rect.top - containerRect.top));
        return;
      }
    }
  };

  const resolveDropIndex = (clientY: number): number | null => {
    if (!editorWrapperRef.current) return null;
    const proseMirror = editorWrapperRef.current.querySelector('.ProseMirror');
    if (!proseMirror) return null;

    const children = Array.from(proseMirror.children) as HTMLElement[];
    for (let i = 0; i < children.length; i++) {
      const rect = children[i]!.getBoundingClientRect();
      if (clientY <= rect.top + rect.height / 2) {
        return i;
      }
    }
    return children.length > 0 ? children.length - 1 : null;
  };

  if (!editor) {
    return (
      <div className="rounded-xl border border-line-subtle p-6 text-sm text-ink-secondary">
        Initializing editor...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {canEdit && (
        <EditorToolbar
          editor={editor}
          version={displayVersion}
          saveState={saveState}
          onSaveNow={() => void performSave()}
        />
      )}

      {errorBanner && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-status-warning/40 bg-status-warning/10 px-4 py-2.5 text-xs text-ink"
        >
          <span>{errorBanner}</span>
          {saveState === 'conflict' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                loadedPageIdRef.current = '';
                onReloadLatest();
              }}
            >
              Reload latest
            </Button>
          )}
        </div>
      )}

      {canEdit && (
        <BubbleMenu
          editor={editor}
          shouldShow={({ editor: ed }) => ed.isEditable && !ed.state.selection.empty}
          className="rounded-lg border border-line-default bg-elevated px-1.5 py-1 shadow-elevated"
        >
          <InlineFormattingControls editor={editor} compact />
        </BubbleMenu>
      )}

      <div
        ref={editorWrapperRef}
        className="workspace-editor relative rounded-xl border border-line-subtle bg-canvas px-6 py-5 pl-10 transition-colors focus-within:border-line-default"
        onMouseMove={(e) => {
          if (canEdit) updateHoveredBlockFromPointer(e.clientY);
        }}
        onMouseLeave={() => setHoveredBlockIndex(null)}
        onDragOver={(e) => {
          if (draggingBlockIdxRef.current !== null) {
            e.preventDefault();
          }
        }}
        onDrop={(e) => {
          const fromIdx = draggingBlockIdxRef.current;
          draggingBlockIdxRef.current = null;
          if (fromIdx === null || !canEdit) return;
          e.preventDefault();
          const targetIdx = resolveDropIndex(e.clientY);
          if (targetIdx !== null && targetIdx !== fromIdx) {
            moveTopLevelBlock(editor, fromIdx, targetIdx);
          }
        }}
      >
        {canEdit && hoveredBlockIndex !== null && (
          <button
            type="button"
            draggable
            aria-label={`Drag block ${hoveredBlockIndex + 1} to reorder`}
            title="Drag to reorder block"
            onDragStart={(e) => {
              draggingBlockIdxRef.current = hoveredBlockIndex;
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', String(hoveredBlockIndex));
            }}
            onDragEnd={() => {
              draggingBlockIdxRef.current = null;
            }}
            style={{ top: `${gripTopOffset}px` }}
            className="absolute left-2 z-10 flex h-6 w-6 cursor-grab items-center justify-center rounded text-ink-tertiary hover:bg-muted hover:text-ink active:cursor-grabbing"
          >
            <GripVertical className="h-4 w-4" />
          </button>
        )}

        <EditorContent editor={editor} aria-label="Document editor canvas" />
      </div>
    </div>
  );
}
