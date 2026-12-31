import Collaboration, { isChangeOrigin } from '@tiptap/extension-collaboration';
import CollaborationCaret from '@tiptap/extension-collaboration-caret';
import { Placeholder } from '@tiptap/extensions';
import Highlight from '@tiptap/extension-highlight';
import { TableKit } from '@tiptap/extension-table';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import { BackgroundColor, Color, TextStyle } from '@tiptap/extension-text-style';
import { EditorContent, useEditor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import { prosemirrorToYXmlFragment } from '@tiptap/y-tiptap';
import { GripVertical } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Y from 'yjs';
import { Button } from '../../components/ui/Button';
import { ApiClientError } from '../../lib/api-client';
import type { TiptapDocumentJson } from '../pages/pages.api';
import type { PresenceUser, SocketClientLike } from '../realtime/realtime.types';
import { SocketYjsProvider } from '../realtime/SocketYjsProvider';
import { EditorToolbar, type EditorSaveState } from './EditorToolbar';
import { EditorUploadProvider } from './EditorUploadContext';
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
import { UnsavedChangesPrompt } from './UnsavedChangesPrompt';

const DEFAULT_RETRY_DELAYS_MS = [1000, 2000, 4000];

interface CollaborativeUserConfig {
  id: string;
  name: string;
  color: string;
}

interface WorkSpaceEditorProps {
  workspaceId?: string;
  pageId: string;
  initialVersion: number;
  initialDocument: TiptapDocumentJson;
  canEdit: boolean;
  onSaveDocument: (payload: {
    expectedVersion: number;
    document: TiptapDocumentJson;
    signal?: AbortSignal;
  }) => Promise<{ version: number; document: TiptapDocumentJson }>;
  onReloadLatest: () => void;
  onAttachmentUploaded?: () => void;
  debounceMs?: number;
  maxWaitMs?: number;
  retryDelaysMs?: number[];
  socket?: SocketClientLike | null;
  collaborativeUser?: CollaborativeUserConfig;
  onPresenceChange?: (users: PresenceUser[]) => void;
  onRoomReset?: (newVersion: number) => void;
  onAccessRevoked?: () => void;
  onResolveConflictVersion?: () => Promise<number | null>;
}

const DEFAULT_EMPTY_DOC: TiptapDocumentJson = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

export function WorkSpaceEditor({
  workspaceId,
  pageId,
  initialVersion,
  initialDocument,
  canEdit,
  onSaveDocument,
  onReloadLatest,
  onAttachmentUploaded,
  debounceMs = 800,
  maxWaitMs = 3000,
  retryDelaysMs = DEFAULT_RETRY_DELAYS_MS,
  socket = null,
  collaborativeUser,
  onPresenceChange,
  onRoomReset,
  onAccessRevoked,
  onResolveConflictVersion,
}: WorkSpaceEditorProps) {
  const versionRef = useRef<number>(initialVersion);
  const loadedPageIdRef = useRef<string>(pageId);
  const initialDocumentRef = useRef<TiptapDocumentJson>(initialDocument);
  initialDocumentRef.current = initialDocument;

  const collaborativeUserRef = useRef(collaborativeUser);
  collaborativeUserRef.current = collaborativeUser;
  const onPresenceChangeRef = useRef(onPresenceChange);
  onPresenceChangeRef.current = onPresenceChange;
  const onRoomResetRef = useRef(onRoomReset);
  onRoomResetRef.current = onRoomReset;
  const onAccessRevokedRef = useRef(onAccessRevoked);
  onAccessRevokedRef.current = onAccessRevoked;

  const [remoteCanEdit, setRemoteCanEdit] = useState<boolean>(true);
  const effectiveCanEdit = canEdit && remoteCanEdit;

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxWaitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef<boolean>(false);
  const queuedFollowUpRef = useRef<boolean>(false);
  const dirtySinceSaveStartRef = useRef<boolean>(false);
  const editorWrapperRef = useRef<HTMLDivElement | null>(null);
  const draggingBlockIdxRef = useRef<number | null>(null);

  const [displayVersion, setDisplayVersion] = useState(initialVersion);
  const [saveState, setSaveState] = useState<EditorSaveState>('saved');
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [hoveredBlockIndex, setHoveredBlockIndex] = useState<number | null>(null);
  const [gripTopOffset, setGripTopOffset] = useState<number>(0);

  const editorInstanceRef = useRef<ReturnType<typeof useEditor>>(null);
  const isCollaborative = Boolean(socket && collaborativeUser);

  const realtimeSession = useMemo(() => {
    if (!socket || !collaborativeUserRef.current) {
      return null;
    }
    const doc = new Y.Doc();
    const provider = new SocketYjsProvider({
      socket,
      pageId,
      doc,
      getInitialDocument: () => initialDocumentRef.current,
      onSeedFromDocument: (ydoc, seedDoc) => {
        const currentEditor = editorInstanceRef.current;
        if (!currentEditor || currentEditor.isDestroyed) return;
        const normalizedSeed = seedDoc.content?.length ? seedDoc : DEFAULT_EMPTY_DOC;
        try {
          const pmDoc = currentEditor.schema.nodeFromJSON(normalizedSeed);
          ydoc.transact(() => {
            prosemirrorToYXmlFragment(pmDoc, ydoc.getXmlFragment('default'));
          }, 'seed');
        } catch {
          currentEditor.commands.setContent(normalizedSeed, { emitUpdate: false });
        }
      },
      onPresenceChange: (users) => {
        onPresenceChangeRef.current?.(users);
      },
      onRemoteSaved: (payload) => {
        versionRef.current = Math.max(versionRef.current, payload.version);
        setDisplayVersion((prev) => Math.max(prev, payload.version));
        if (
          payload.savedByUserId !== collaborativeUserRef.current?.id &&
          !dirtySinceSaveStartRef.current &&
          !inFlightRef.current
        ) {
          setSaveState('saved');
          setErrorBanner(null);
        }
      },
      onRoleUpdated: (nextCanEdit) => {
        setRemoteCanEdit(nextCanEdit);
      },
      onRoomReset: (payload) => {
        onRoomResetRef.current?.(payload.version);
      },
      onAccessRevoked: () => {
        onAccessRevokedRef.current?.();
      },
    });
    return { doc, provider };
    // Rebuilt cleanly per mounted pageId / socket lifecycle via WorkSpaceEditor key
  }, [pageId, socket]);

  const clearScheduledTimers = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (maxWaitTimerRef.current) {
      clearTimeout(maxWaitTimerRef.current);
      maxWaitTimerRef.current = null;
    }
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        ...(realtimeSession ? { undoRedo: false } : {}),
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
      ...(realtimeSession && collaborativeUserRef.current
        ? [
            Collaboration.configure({
              document: realtimeSession.doc,
            }),
            CollaborationCaret.configure({
              provider: realtimeSession.provider,
              user: {
                name: collaborativeUserRef.current.name,
                color: collaborativeUserRef.current.color,
              },
            }),
          ]
        : []),
    ],
    [realtimeSession],
  );

  const editor = useEditor(
    {
      editable: effectiveCanEdit,
      ...(isCollaborative
        ? {}
        : {
            content: initialDocument?.content?.length ? initialDocument : DEFAULT_EMPTY_DOC,
          }),
      extensions,
    },
    [],
  );
  editorInstanceRef.current = editor;

  const performSave = useCallback(
    async (mode: 'auto' | 'manual' = 'manual', currentRetryIndex = 0): Promise<boolean> => {
      if (!editor || editor.isDestroyed || !effectiveCanEdit) return true;
      clearScheduledTimers();

      if (inFlightRef.current) {
        if (mode === 'auto') {
          queuedFollowUpRef.current = true;
          return false;
        }
        // Manual Save / Cmd+S supersedes stalled network save using AbortController
        abortControllerRef.current?.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      inFlightRef.current = true;
      queuedFollowUpRef.current = false;
      dirtySinceSaveStartRef.current = false;

      const snapshotVersion = versionRef.current;
      const json = editor.getJSON() as TiptapDocumentJson;

      setSaveState('saving');
      setErrorBanner(null);

      try {
        const saved = await onSaveDocument({
          expectedVersion: snapshotVersion,
          document: json,
          signal: controller.signal,
        });

        if (controller.signal.aborted) {
          return false;
        }

        versionRef.current = Math.max(versionRef.current, saved.version);
        setDisplayVersion((prev) => Math.max(prev, saved.version));
        setRetryAttempt(0);

        if (dirtySinceSaveStartRef.current || queuedFollowUpRef.current) {
          setSaveState('dirty');
          queueMicrotask(() => {
            void performSave('auto', 0);
          });
          return false;
        }

        setSaveState('saved');
        return true;
      } catch (error) {
        if (
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === 'AbortError') ||
          (error instanceof Error && error.name === 'AbortError')
        ) {
          return false;
        }

        if (error instanceof ApiClientError && error.status === 409) {
          if (isCollaborative && onResolveConflictVersion && currentRetryIndex === 0) {
            const latestVersion = await onResolveConflictVersion();
            if (latestVersion !== null && latestVersion > snapshotVersion) {
              versionRef.current = latestVersion;
              setDisplayVersion(latestVersion);
              return performSave(mode, currentRetryIndex + 1);
            }
          }
          setRetryAttempt(0);
          setSaveState('conflict');
          setErrorBanner(
            'This page was updated elsewhere. Reload the latest version before saving new changes.',
          );
          return false;
        }

        const isNonRetryableClientError =
          error instanceof ApiClientError && error.status >= 400 && error.status < 500;

        if (!isNonRetryableClientError && currentRetryIndex < retryDelaysMs.length) {
          const nextAttempt = currentRetryIndex + 1;
          const delay = retryDelaysMs[currentRetryIndex] ?? 1000;
          setRetryAttempt(nextAttempt);
          setSaveState('retrying');
          setErrorBanner(
            `Temporary save issue. Retrying automatically (attempt ${nextAttempt}/${retryDelaysMs.length})...`,
          );
          retryTimerRef.current = setTimeout(() => {
            void performSave('auto', nextAttempt);
          }, delay);
          return false;
        }

        setSaveState('error');
        setErrorBanner(error instanceof Error ? error.message : 'Unable to save page content');
        return false;
      } finally {
        if (abortControllerRef.current === controller) {
          inFlightRef.current = false;
        }
      }
    },
    [
      clearScheduledTimers,
      editor,
      effectiveCanEdit,
      isCollaborative,
      onResolveConflictVersion,
      onSaveDocument,
      retryDelaysMs,
    ],
  );

  // Connect SocketYjsProvider cleanly with React StrictMode safe lifecycle
  useEffect(() => {
    if (!realtimeSession || !editor || editor.isDestroyed) {
      return;
    }
    realtimeSession.provider.connect();
    realtimeSession.provider.notifyEditorReady();
    return () => {
      realtimeSession.provider.disconnect();
    };
  }, [editor, realtimeSession]);

  // Reset editor content only when navigating to a different page (offline mode)
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    clearScheduledTimers();
    abortControllerRef.current?.abort();
    inFlightRef.current = false;
    queuedFollowUpRef.current = false;
    dirtySinceSaveStartRef.current = false;

    if (loadedPageIdRef.current !== pageId) {
      loadedPageIdRef.current = pageId;
      versionRef.current = initialVersion;
      setDisplayVersion(initialVersion);
      setSaveState('saved');
      setRetryAttempt(0);
      setErrorBanner(null);
      if (!isCollaborative) {
        editor.commands.setContent(
          initialDocument?.content?.length ? initialDocument : DEFAULT_EMPTY_DOC,
          { emitUpdate: false },
        );
      }
    }
  }, [clearScheduledTimers, editor, initialDocument, initialVersion, isCollaborative, pageId]);

  // Abort pending timers/requests on component unmount cleanly
  useEffect(() => {
    return () => {
      clearScheduledTimers();
      abortControllerRef.current?.abort();
    };
  }, [clearScheduledTimers]);

  // Sync permission toggle without resetting unsaved edits unnecessarily
  useEffect(() => {
    if (editor && !editor.isDestroyed) {
      editor.setEditable(effectiveCanEdit);
    }
  }, [editor, effectiveCanEdit]);

  // Track local edits only (skip incoming Yjs remote CRDT merges) -> mark dirty + debounce save
  useEffect(() => {
    if (!editor || !effectiveCanEdit) return;

    const onUpdate = ({ transaction }: { transaction: Parameters<typeof isChangeOrigin>[0] }) => {
      if (isCollaborative && isChangeOrigin(transaction)) {
        return;
      }

      dirtySinceSaveStartRef.current = true;
      setSaveState('dirty');
      setRetryAttempt(0);
      setErrorBanner(null);

      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        void performSave('auto', 0);
      }, debounceMs);

      if (!maxWaitTimerRef.current) {
        maxWaitTimerRef.current = setTimeout(() => {
          void performSave('auto', 0);
        }, maxWaitMs);
      }
    };

    editor.on('update', onUpdate);
    return () => {
      editor.off('update', onUpdate);
    };
  }, [debounceMs, editor, effectiveCanEdit, isCollaborative, maxWaitMs, performSave]);

  // Browser tab / close navigation protection when unsaved changes exist
  const hasUnsavedChanges = effectiveCanEdit && saveState !== 'saved';
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Cmd/Ctrl+S immediate save shortcut inside editor container
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void performSave('manual', 0);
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

  const uploadTarget = useMemo(
    () => (workspaceId ? { workspaceId, pageId, onAttachmentUploaded } : null),
    [onAttachmentUploaded, pageId, workspaceId],
  );

  if (!editor) {
    return (
      <div className="rounded-xl border border-line-subtle p-6 text-sm text-ink-secondary">
        Initializing editor...
      </div>
    );
  }

  return (
    <EditorUploadProvider value={uploadTarget}>
      <div className="space-y-4">
      <UnsavedChangesPrompt
        isBlocked={hasUnsavedChanges}
        onSaveAndProceed={() => performSave('manual', 0)}
      />

      {effectiveCanEdit && (
        <EditorToolbar
          editor={editor}
          version={displayVersion}
          saveState={saveState}
          retryAttempt={retryAttempt}
          maxRetries={retryDelaysMs.length}
          onSaveNow={() => void performSave('manual', 0)}
        />
      )}

      {errorBanner && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-status-warning/40 bg-status-warning/10 px-4 py-2.5 text-xs text-ink"
        >
          <span>{errorBanner}</span>
          <div className="flex items-center gap-2">
            {(saveState === 'error' || saveState === 'retrying') && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void performSave('manual', 0)}
              >
                Retry now
              </Button>
            )}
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
        </div>
      )}

      {effectiveCanEdit && (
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
          if (effectiveCanEdit) updateHoveredBlockFromPointer(e.clientY);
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
          if (fromIdx === null || !effectiveCanEdit) return;
          e.preventDefault();
          const targetIdx = resolveDropIndex(e.clientY);
          if (targetIdx !== null && targetIdx !== fromIdx) {
            moveTopLevelBlock(editor, fromIdx, targetIdx);
          }
        }}
      >
        {effectiveCanEdit && hoveredBlockIndex !== null && (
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
    </EditorUploadProvider>
  );
}
