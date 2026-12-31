import {
  Check,
  ChevronsUpDown,
  FileText,
  Home,
  LogOut,
  Menu,
  PanelLeftClose,
  Plus,
  Settings,
  UserCog,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Logo } from '../../components/common/Logo';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { cn } from '../../lib/cn';
import { useWorkspaceUiStore } from '../../stores/workspace.store';
import { useCurrentUser, useLogoutMutation } from '../auth/useAuth';
import { CreateWorkspaceModal } from './CreateWorkspaceModal';
import type { WorkspaceSummaryDto } from './workspace.api';
import { WorkspaceIcon } from './WorkspaceIcon';

interface WorkspaceShellProps {
  workspaces: WorkspaceSummaryDto[];
  activeWorkspace: WorkspaceSummaryDto | null;
  pageTitle: string;
  children: ReactNode;
}

export function WorkspaceShell({
  workspaces,
  activeWorkspace,
  pageTitle,
  children,
}: WorkspaceShellProps) {
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const logoutMutation = useLogoutMutation();
  const {
    sidebarOpen,
    toggleSidebar,
    setSidebarOpen,
    setActiveWorkspaceId,
    setCreateModalOpen,
  } = useWorkspaceUiStore();
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const handleSelectWorkspace = (ws: WorkspaceSummaryDto) => {
    setActiveWorkspaceId(ws.id);
    setSwitcherOpen(false);
    navigate(`/workspace/${ws.id}`);
  };

  const handleLogout = async () => {
    await logoutMutation.mutateAsync();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/35 md:hidden"
        />
      )}

      {/* Left Sidebar Rail */}
      <aside
        aria-label="Workspace navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-line-subtle bg-sidebar transition-transform duration-200 md:static',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full md:hidden',
        )}
      >
        {/* Workspace Switcher */}
        <div className="relative border-b border-line-subtle p-3">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={switcherOpen}
            onClick={() => setSwitcherOpen((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left transition-colors hover:bg-muted"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
                <WorkspaceIcon icon={activeWorkspace?.icon ?? null} className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">
                  {activeWorkspace?.name ?? 'Select workspace'}
                </p>
                <p className="text-[11px] text-ink-tertiary">
                  {activeWorkspace ? `${activeWorkspace.role} · ${activeWorkspace.memberCount} members` : 'No workspace'}
                </p>
              </div>
            </div>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-ink-tertiary" aria-hidden="true" />
          </button>

          {switcherOpen && (
            <div
              role="listbox"
              aria-label="Switch workspace"
              className="absolute left-3 right-3 top-16 z-50 rounded-lg border border-line-subtle bg-elevated p-1.5 shadow-elevated"
            >
              <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-ink-tertiary">
                Your Workspaces
              </p>
              <div className="max-h-56 space-y-0.5 overflow-y-auto">
                {workspaces.map((ws) => {
                  const selected = ws.id === activeWorkspace?.id;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => handleSelectWorkspace(ws)}
                      className={cn(
                        'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm transition-colors',
                        selected ? 'bg-accent-soft text-accent' : 'text-ink hover:bg-muted',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <WorkspaceIcon icon={ws.icon} className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate font-medium">{ws.name}</span>
                      </span>
                      <span className="ml-2 flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold uppercase text-ink-tertiary">
                          {ws.role}
                        </span>
                        {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-1.5 border-t border-line-subtle pt-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSwitcherOpen(false);
                    setCreateModalOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-accent hover:bg-accent-soft"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create workspace
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav aria-label="Workspace sidebar" className="flex-1 space-y-6 overflow-y-auto p-3">
          <div className="space-y-1">
            {activeWorkspace && (
              <>
                <Link
                  to={`/workspace/${activeWorkspace.id}`}
                  className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-ink-secondary hover:bg-muted hover:text-ink"
                >
                  <Home className="h-4 w-4" aria-hidden="true" />
                  Workspace Overview
                </Link>
                <Link
                  to={`/workspace/${activeWorkspace.id}/settings`}
                  className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-ink-secondary hover:bg-muted hover:text-ink"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  Members &amp; Settings
                </Link>
              </>
            )}
            <Link
              to="/settings"
              className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-ink-secondary hover:bg-muted hover:text-ink"
            >
              <UserCog className="h-4 w-4" aria-hidden="true" />
              Account Settings
            </Link>
          </div>

          <div>
            <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-tertiary">
              Pages (Phase 3)
            </p>
            <div className="rounded-md border border-dashed border-line-subtle bg-canvas/50 p-3 text-xs text-ink-tertiary">
              <div className="flex items-center gap-2 font-medium text-ink-secondary">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Nested page tree next
              </div>
              <p className="mt-1">
                Hierarchical documents &amp; breadcrumbs arrive in Phase 3.
              </p>
            </div>
          </div>
        </nav>

        <div className="border-t border-line-subtle p-3">
          <div className="flex items-center justify-between gap-2">
            <Link to="/" className="opacity-85 hover:opacity-100">
              <Logo compact />
            </Link>
            <span className="truncate text-xs text-ink-secondary">{user?.displayName}</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 items-center justify-between border-b border-line-subtle bg-canvas px-4">
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              onClick={toggleSidebar}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="h-4 w-4 hidden md:block" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
              <Menu className="h-4 w-4 md:hidden" />
            </Button>
            <span className="truncate text-sm font-medium text-ink">{pageTitle}</span>
            {activeWorkspace && <Badge variant="accent">{activeWorkspace.role}</Badge>}
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void handleLogout()}
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
            >
              Sign out
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6 sm:p-8">{children}</main>
      </div>

      <CreateWorkspaceModal />
    </div>
  );
}
