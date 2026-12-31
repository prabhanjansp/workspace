import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { AUTH_QUERY_KEY } from '../features/auth/useAuth';
import { SettingsPage } from '../features/settings/SettingsPage';

function renderWithQuery(initialRoute: string, ui: React.ReactNode, seededUser?: unknown) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  if (seededUser) {
    client.setQueryData(AUTH_QUERY_KEY, seededUser);
  }

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/workspace" element={<div>Workspace Home</div>} />
          <Route path="*" element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 1 Auth & Settings UI flows', () => {
  it('validates registration fields and redirects to /workspace on success', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          message: 'Account registered successfully',
          data: {
            user: {
              id: 'u-1',
              email: 'ada@workspace.dev',
              displayName: 'Ada Lovelace',
              avatarUrl: null,
              themePreference: 'system',
              createdAt: new Date().toISOString(),
            },
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    renderWithQuery('/register', <RegisterPage />);

    await user.type(screen.getByLabelText(/Full name/i), 'Ada Lovelace');
    await user.type(screen.getByLabelText(/Email address/i), 'ada@workspace.dev');
    await user.type(screen.getByLabelText(/Password/i), 'weak');
    await user.click(screen.getByRole('button', { name: /Create account/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/at least 8 characters/i);

    await user.clear(screen.getByLabelText(/Password/i));
    await user.type(screen.getByLabelText(/Password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /Create account/i }));

    await waitFor(() => {
      expect(screen.getByText('Workspace Home')).toBeInTheDocument();
    });
  });

  it('displays server error alert on invalid login credentials', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    renderWithQuery('/login', <LoginPage />);

    await user.type(screen.getByLabelText(/Email address/i), 'ada@workspace.dev');
    await user.type(screen.getByLabelText(/Password/i), 'WrongPass123');
    await user.click(screen.getByRole('button', { name: /Sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password');
    });
  });

  it('renders active sessions and revokes a secondary session from SettingsPage', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/sessions') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'ok',
            data: {
              sessions: [
                {
                  id: 's-1',
                  userAgent: 'Desktop Chrome',
                  ipAddress: '127.0.0.1',
                  isCurrent: true,
                  lastActiveAt: new Date().toISOString(),
                  expiresAt: new Date().toISOString(),
                  createdAt: new Date().toISOString(),
                },
                {
                  id: 's-2',
                  userAgent: 'Mobile Safari',
                  ipAddress: '127.0.0.1',
                  isCurrent: false,
                  lastActiveAt: new Date().toISOString(),
                  expiresAt: new Date().toISOString(),
                  createdAt: new Date().toISOString(),
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.endsWith('/auth/sessions/s-2') && init?.method === 'DELETE') {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'revoked',
            data: { revokedSessionId: 's-2' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.endsWith('/users/me')) {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'ok',
            data: {
              user: {
                id: 'u-1',
                email: 'ada@workspace.dev',
                displayName: 'Ada Lovelace',
                avatarUrl: null,
                themePreference: 'light',
                createdAt: new Date().toISOString(),
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response(JSON.stringify({ success: true, data: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderWithQuery('/settings', <SettingsPage />, {
      id: 'u-1',
      email: 'ada@workspace.dev',
      displayName: 'Ada Lovelace',
      avatarUrl: null,
      themePreference: 'light',
      createdAt: new Date().toISOString(),
    });

    await waitFor(() => {
      expect(screen.getByText('Mobile Safari')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Revoke/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining('/auth/sessions/s-2'),
        expect.objectContaining({ method: 'DELETE' }),
      );
    });
  });
});
