import {
  Check,
  ChevronRight,
  ChevronsUpDown,
  Database,
  Home,
  LogOut,
  Menu,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Star,
  Trash2,
  UserCog,
} from 'lucide-react';
import { useState, useEffect, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Logo } from '../../components/common/Logo';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { cn } from '../../lib/cn';
import { useWorkspaceUiStore } from '../../stores/workspace.store';
import { useCurrentUser, useLogoutMutation } from '../auth/useAuth';
import type { PageBreadcrumbDto } from '../pages/pages.api';
import { PageIcon } from '../pages/PageIcon';
import { PageTree } from '../pages/PageTree';
import { useCreatePageMutation, useWorkspacePagesQuery } from '../pages/usePages';
import { CreateDatabaseModal } from '../databases/CreateDatabaseModal';
import { useWorkspaceDatabasesQuery } from '../databases/useDatabases';
import { NotificationCenter } from '../collaboration/NotificationCenter';
import { CommandPalette } from '../search/CommandPalette';
import { CreateWorkspaceModal } from './CreateWorkspaceModal';
import type { WorkspaceSummaryDto } from './workspace.api';
import { WorkspaceIcon } from './WorkspaceIcon';

interface WorkspaceShellProps {
  workspaces: WorkspaceSummaryDto[];
  activeWorkspace: WorkspaceSummaryDto | null;
  pageTitle: string;
  activePageId?: string;
  activeDatabaseId?: string;
  breadcrumbs?: PageBreadcrumbDto[];
  headerActions?: ReactNode;
  children: ReactNode;
}

export function WorkspaceShell({
  workspaces,
  activeWorkspace,
  pageTitle,
  activePageId,
  activeDatabaseId,
  breadcrumbs,
  headerActions,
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
    createDatabaseModalOpen,
    setCreateDatabaseModalOpen,
    searchPaletteOpen,
    setSearchPaletteOpen,
  } = useWorkspaceUiStore();
  const [switcherOpen, setSwitcherOpen] = useState(false);

  useEffect(() => {
    if (!activeWorkspace) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchPaletteOpen(!searchPaletteOpen);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeWorkspace, searchPaletteOpen, setSearchPaletteOpen]);

  const canEditPages =
    activeWorkspace?.role === 'OWNER' ||
    activeWorkspace?.role === 'ADMIN' ||
    activeWorkspace?.role === 'EDITOR';

  const pagesQuery = useWorkspacePagesQuery(activeWorkspace?.id);
  const databasesQuery = useWorkspaceDatabasesQuery(activeWorkspace?.id);
  const createPageMutation = useCreatePageMutation(activeWorkspace?.id ?? '');

  const handleSelectWorkspace = (ws: WorkspaceSummaryDto) => {
    setActiveWorkspaceId(ws.id);
    setSwitcherOpen(false);
    navigate(`/workspace/${ws.id}`);
  };

  const handleCreatePage = async (parentId: string | null = null) => {
    if (!activeWorkspace) return;
    const created = await createPageMutation.mutateAsync({
      title: 'Untitled',
      parentId,
    });
    navigate(`/workspace/${activeWorkspace.id}/pages/${created.id}`);
  };

  const handleLogout = async () => {
    await logoutMutation.mutateAsync();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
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
                  {activeWorkspace
                    ? `${activeWorkspace.role} · ${activeWorkspace.memberCount} members`
                    : 'No workspace'}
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

        {/* Navigation & Nested Page Tree */}
        <nav aria-label="Workspace sidebar" className="flex-1 space-y-5 overflow-y-auto p-3">
          <div className="space-y-1">
            {activeWorkspace && (
              <>
                <button
                  type="button"
                  onClick={() => setSearchPaletteOpen(true)}
                  className="flex w-full items-center justify-between gap-2 rounded-md border border-line-subtle bg-canvas px-2.5 py-1.5 text-sm text-ink-secondary transition-colors hover:border-accent hover:text-ink"
                >
                  <span className="flex items-center gap-2">
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    Search
                  </span>
                  <kbd className="rounded bg-surface-elevated px-1.5 py-0.5 text-[10px] font-medium text-ink-tertiary">
                    ⌘K
                  </kbd>
                </button>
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

          {activeWorkspace && (pagesQuery.data?.favorites.length ?? 0) > 0 && (
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-tertiary">
                <Star className="h-3 w-3" aria-hidden="true" />
                Favorites
              </p>
              <ul className="space-y-0.5">
                {pagesQuery.data?.favorites.map((fav) => (
                  <li key={fav.id}>
                    <Link
                      to={`/workspace/${activeWorkspace.id}/pages/${fav.id}`}
                      className={cn(
                        'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors',
                        fav.id === activePageId
                          ? 'bg-accent-soft font-medium text-accent'
                          : 'text-ink-secondary hover:bg-muted hover:text-ink',
                      )}
                    >
                      <PageIcon icon={fav.icon} className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{fav.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {activeWorkspace && (
            <div>
              <div className="mb-1.5 flex items-center justify-between px-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-tertiary">
                  Pages
                </span>
                {canEditPages && (
                  <button
                    type="button"
                    aria-label="New root page"
                    title="New page"
                    onClick={() => void handleCreatePage(null)}
                    className="flex h-5 w-5 items-center justify-center rounded text-ink-tertiary hover:bg-muted hover:text-ink"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <PageTree
                workspaceId={activeWorkspace.id}
                nodes={pagesQuery.data?.tree ?? []}
                activePageId={activePageId}
                canEdit={Boolean(canEditPages)}
                onAddSubpage={(parentId) => void handleCreatePage(parentId)}
              />
            </div>
          )}

          {activeWorkspace && (
            <div>
              <div className="mb-1.5 flex items-center justify-between px-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-tertiary">
                  Databases
                </span>
                {canEditPages && (
                  <button
                    type="button"
                    aria-label="New database"
                    title="New database"
                    onClick={() => setCreateDatabaseModalOpen(true)}
                    className="flex h-5 w-5 items-center justify-center rounded text-ink-tertiary hover:bg-muted hover:text-ink"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {(databasesQuery.data?.length ?? 0) === 0 ? (
                <p className="px-2.5 py-1 text-xs text-ink-tertiary">No databases yet</p>
              ) : (
                <div className="space-y-0.5">
                  {databasesQuery.data?.map((db) => {
                    const isActive = activeDatabaseId === db.id;
                    return (
                      <Link
                        key={db.id}
                        to={`/workspace/${activeWorkspace.id}/databases/${db.id}`}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors',
                          isActive
                            ? 'bg-accent-soft font-medium text-accent'
                            : 'text-ink-secondary hover:bg-muted hover:text-ink',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Database className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{db.title}</span>
                        </span>
                        <span className="shrink-0 text-[11px] text-ink-tertiary">{db.rowCount}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeWorkspace && (
            <div className="pt-2">
              <Link
                to={`/workspace/${activeWorkspace.id}/trash`}
                className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-ink-tertiary hover:bg-muted hover:text-ink"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Trash
              </Link>
            </div>
          )}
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
        <header className="flex h-12 items-center justify-between gap-3 border-b border-line-subtle bg-canvas px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              onClick={toggleSidebar}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="hidden h-4 w-4 md:block" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
              <Menu className="h-4 w-4 md:hidden" />
            </Button>

            {breadcrumbs && breadcrumbs.length > 0 && activeWorkspace ? (
              <nav aria-label="Page breadcrumbs" className="flex min-w-0 items-center gap-1 text-sm">
                <Link
                  to={`/workspace/${activeWorkspace.id}`}
                  className="hidden shrink-0 text-ink-tertiary hover:text-ink sm:inline"
                >
                  {activeWorkspace.name}
                </Link>
                {breadcrumbs.map((crumb, idx) => {
                  const isLast = idx === breadcrumbs.length - 1;
                  return (
                    <span key={crumb.id} className="flex min-w-0 items-center gap-1">
                      <ChevronRight
                        className="h-3.5 w-3.5 shrink-0 text-ink-tertiary"
                        aria-hidden="true"
                      />
                      {isLast ? (
                        <span className="truncate font-medium text-ink">{crumb.title}</span>
                      ) : (
                        <Link
                          to={`/workspace/${activeWorkspace.id}/pages/${crumb.id}`}
                          className="truncate text-ink-secondary hover:text-ink"
                        >
                          {crumb.title}
                        </Link>
                      )}
                    </span>
                  );
                })}
              </nav>
            ) : (
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-medium text-ink">{pageTitle}</span>
                {activeWorkspace && <Badge variant="accent">{activeWorkspace.role}</Badge>}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {activeWorkspace && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Open command palette"
                onClick={() => setSearchPaletteOpen(true)}
                leftIcon={<Search className="h-3.5 w-3.5" />}
                className="hidden sm:inline-flex"
              >
                Search
              </Button>
            )}
            {headerActions}
            <NotificationCenter />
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
      {activeWorkspace && (
        <>
          <CreateDatabaseModal
            workspaceId={activeWorkspace.id}
            isOpen={createDatabaseModalOpen}
            onClose={() => setCreateDatabaseModalOpen(false)}
          />
          <CommandPalette
            workspaceId={activeWorkspace.id}
            workspaceName={activeWorkspace.name}
            isOpen={searchPaletteOpen}
            onClose={() => setSearchPaletteOpen(false)}
          />
        </>
      )}
    </div>
  );
}
