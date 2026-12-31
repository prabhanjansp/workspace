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
  setActiveWorkspaceId: (id: string | null) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setCreateModalOpen: (open: boolean) => void;
}

export const useWorkspaceUiStore = create<WorkspaceUiState>((set) => ({
  activeWorkspaceId: readStoredWorkspaceId(),
  sidebarOpen: true,
  createModalOpen: false,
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
}));
