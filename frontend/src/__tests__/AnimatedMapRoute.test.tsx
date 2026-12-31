import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AnimatedMapRoute } from '../features/landing/AnimatedMapRoute';

function mockReducedMotion(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? matches : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('AnimatedMapRoute', () => {
  it('renders all four waypoints and lets users navigate between stages', async () => {
    mockReducedMotion(false);
    const user = userEvent.setup();

    render(<AnimatedMapRoute />);

    expect(screen.getByText('Capture ideas at the origin')).toBeInTheDocument();
    expect(screen.getByText('Route information into structured views')).toBeInTheDocument();

    const thirdWaypoint = screen.getByRole('button', {
      name: /Route information into structured views/i,
    });
    await user.click(thirdWaypoint);

    expect(thirdWaypoint).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText(/Active Destination:/i)).toHaveTextContent('Databases & Kanban');
  });

  it('respects prefers-reduced-motion by rendering complete static route', () => {
    mockReducedMotion(true);

    render(<AnimatedMapRoute />);

    const path = screen.getByTestId('animated-route-path');
    expect(path).toHaveAttribute('stroke-dashoffset', '0');
    expect(screen.getByText('Reduced motion · Static view')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pause route/i })).not.toBeInTheDocument();
  });
});
