import { create } from 'zustand';

const ACTIVE_WORKSPACE_KEY = 'workspace-active-id';

function readStoredWorkspaceId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(ACTIVE_WORKSPACE_KEY);
  } catch {
    return null;
  }
}

interface WorkspaceUiState {
  activeWorkspaceId: string | null;
  sidebarOpen: boolean;
  createModalOpen: boolean;
  createDatabaseModalOpen: boolean;
  searchPaletteOpen: boolean;
  expandedPageIds: Record<string, boolean>;
  setActiveWorkspaceId: (id: string | null) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setCreateModalOpen: (open: boolean) => void;
  setCreateDatabaseModalOpen: (open: boolean) => void;
  setSearchPaletteOpen: (open: boolean) => void;
  togglePageExpanded: (pageId: string) => void;
  setPageExpanded: (pageId: string, expanded: boolean) => void;
}

export const useWorkspaceUiStore = create<WorkspaceUiState>((set) => ({
  activeWorkspaceId: readStoredWorkspaceId(),
  sidebarOpen: true,
  createModalOpen: false,
  createDatabaseModalOpen: false,
  searchPaletteOpen: false,
  expandedPageIds: {},
  setActiveWorkspaceId: (id) => {
    try {
      if (id) {
        window.localStorage.setItem(ACTIVE_WORKSPACE_KEY, id);
      } else {
        window.localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
    set({ activeWorkspaceId: id });
  },
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setCreateModalOpen: (open) => set({ createModalOpen: open }),
  setCreateDatabaseModalOpen: (open) => set({ createDatabaseModalOpen: open }),
  setSearchPaletteOpen: (open) => set({ searchPaletteOpen: open }),
  togglePageExpanded: (pageId) =>
    set((state) => ({
      expandedPageIds: {
        ...state.expandedPageIds,
        [pageId]: !state.expandedPageIds[pageId],
      },
    })),
  setPageExpanded: (pageId, expanded) =>
    set((state) => ({
      expandedPageIds: {
        ...state.expandedPageIds,
        [pageId]: expanded,
      },
    })),
}));
