import { createContext, useContext } from 'react';

export interface EditorUploadTarget {
  workspaceId: string;
  pageId: string;
  onAttachmentUploaded?: () => void;
}

const EditorUploadContext = createContext<EditorUploadTarget | null>(null);

export const EditorUploadProvider = EditorUploadContext.Provider;

export function useEditorUploadTarget(): EditorUploadTarget | null {
  return useContext(EditorUploadContext);
}
