import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LandingPage } from '../features/landing/LandingPage';

function renderLanding() {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(
      JSON.stringify({
        success: true,
        message: 'WorkSpace API is healthy',
        data: {
          status: 'ok',
          service: 'workspace-api',
          environment: 'test',
          timestamp: new Date().toISOString(),
          uptimeSeconds: 1,
          database: { status: 'not_configured', latencyMs: null },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ),
  );

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('LandingPage', () => {
  it('renders hero copy, custom Warm Stone visual assets, interactive preview tabs, and theme toggle', async () => {
    const user = userEvent.setup();
    renderLanding();

    expect(
      screen.getByRole('heading', { name: /Your knowledge\. Your workspace\. Your way\./i }),
    ).toBeInTheDocument();

    expect(screen.getByAltText(/WorkSpace editorial illustration/i)).toHaveAttribute(
      'src',
      '/assets/hero-studio-illustration.jpg',
    );
    expect(screen.getByAltText(/Warm terracotta and sandstone editorial workspace page cover/i)).toHaveAttribute(
      'src',
      '/assets/cover-warm-terracotta.jpg',
    );
    expect(screen.getByAltText(/Diagram showing connected WorkSpace documents/i)).toHaveAttribute(
      'src',
      '/assets/collaboration-nodes-visual.jpg',
    );

    expect(screen.getByText('2/3 Done')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: /Explore interactive blocks, tables, and Kanban preview/i,
      }),
    );
    expect(screen.getByText('3/3 Done')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Kanban/i }));
    expect(screen.getByRole('heading', { name: 'Sprint Kanban Board' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Table/i }));
    expect(
      screen.getByRole('heading', { name: 'Engineering Roadmap Database' }),
    ).toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: /Switch to dark mode/i });
    await user.click(toggle);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
