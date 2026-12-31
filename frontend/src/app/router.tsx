import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { RedirectIfAuthenticated, RequireAuth } from '../features/auth/RouteGuards';
import { LandingPage } from '../features/landing/LandingPage';

const LoginPage = lazy(() =>
  import('../features/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import('../features/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('../features/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const ResetPasswordPage = lazy(() =>
  import('../features/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
);
const SettingsPage = lazy(() =>
  import('../features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const FoundationStatusPage = lazy(() =>
  import('../features/system/FoundationStatusPage').then((m) => ({
    default: m.FoundationStatusPage,
  })),
);
const WorkspaceDashboardPage = lazy(() =>
  import('../features/workspace/WorkspaceDashboardPage').then((m) => ({
    default: m.WorkspaceDashboardPage,
  })),
);
const WorkspaceSettingsPage = lazy(() =>
  import('../features/workspace/WorkspaceSettingsPage').then((m) => ({
    default: m.WorkspaceSettingsPage,
  })),
);
const AcceptInvitePage = lazy(() =>
  import('../features/workspace/AcceptInvitePage').then((m) => ({ default: m.AcceptInvitePage })),
);
const PageDetailPage = lazy(() =>
  import('../features/pages/PageDetailPage').then((m) => ({ default: m.PageDetailPage })),
);
const TrashPage = lazy(() =>
  import('../features/pages/TrashPage').then((m) => ({ default: m.TrashPage })),
);
const DatabaseDetailPage = lazy(() =>
  import('../features/databases/DatabaseDetailPage').then((m) => ({
    default: m.DatabaseDetailPage,
  })),
);
const SearchPage = lazy(() =>
  import('../features/search/SearchPage').then((m) => ({ default: m.SearchPage })),
);
const PublicPageView = lazy(() =>
  import('../features/collaboration/PublicPageView').then((m) => ({
    default: m.PublicPageView,
  })),
);

function LazyRoute({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-ink-secondary">
          Loading...
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <LandingPage />,
  },
  {
    path: '/foundation',
    element: (
      <LazyRoute>
        <FoundationStatusPage />
      </LazyRoute>
    ),
  },
  {
    path: '/login',
    element: (
      <LazyRoute>
        <RedirectIfAuthenticated>
          <LoginPage />
        </RedirectIfAuthenticated>
      </LazyRoute>
    ),
  },
  {
    path: '/register',
    element: (
      <LazyRoute>
        <RedirectIfAuthenticated>
          <RegisterPage />
        </RedirectIfAuthenticated>
      </LazyRoute>
    ),
  },
  {
    path: '/forgot-password',
    element: (
      <LazyRoute>
        <ForgotPasswordPage />
      </LazyRoute>
    ),
  },
  {
    path: '/reset-password',
    element: (
      <LazyRoute>
        <ResetPasswordPage />
      </LazyRoute>
    ),
  },
  {
    path: '/invite/:token',
    element: (
      <LazyRoute>
        <AcceptInvitePage />
      </LazyRoute>
    ),
  },
  {
    path: '/workspace',
    element: (
      <LazyRoute>
        <RequireAuth>
          <WorkspaceDashboardPage />
        </RequireAuth>
      </LazyRoute>
    ),
  },
  {
    path: '/workspace/:workspaceId',
    element: (
      <LazyRoute>
        <RequireAuth>
          <WorkspaceDashboardPage />
        </RequireAuth>
      </LazyRoute>
    ),
  },
  {
    path: '/workspace/:workspaceId/settings',
    element: (
      <LazyRoute>
        <RequireAuth>
          <WorkspaceSettingsPage />
        </RequireAuth>
      </LazyRoute>
    ),
  },
  {
    path: '/workspace/:workspaceId/pages/:pageId',
    element: (
      <LazyRoute>
        <RequireAuth>
          <PageDetailPage />
        </RequireAuth>
      </LazyRoute>
    ),
  },
  {
    path: '/workspace/:workspaceId/databases/:databaseId',
    element: (
      <LazyRoute>
        <RequireAuth>
          <DatabaseDetailPage />
        </RequireAuth>
      </LazyRoute>
    ),
  },
  {
    path: '/workspace/:workspaceId/search',
    element: (
      <LazyRoute>
        <RequireAuth>
          <SearchPage />
        </RequireAuth>
      </LazyRoute>
    ),
  },
  {
    path: '/public/pages/:pageId',
    element: (
      <LazyRoute>
        <PublicPageView />
      </LazyRoute>
    ),
  },
  {
    path: '/workspace/:workspaceId/trash',
    element: (
      <LazyRoute>
        <RequireAuth>
          <TrashPage />
        </RequireAuth>
      </LazyRoute>
    ),
  },
  {
    path: '/settings',
    element: (
      <LazyRoute>
        <RequireAuth>
          <SettingsPage />
        </RequireAuth>
      </LazyRoute>
    ),
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
