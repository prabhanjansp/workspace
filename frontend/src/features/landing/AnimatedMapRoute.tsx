import { Compass, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';

export interface RouteWaypoint {
  id: string;
  stepNumber: string;
  label: string;
  badge: string;
  title: string;
  description: string;
  x: number;
  y: number;
  progress: number;
}

export const ROUTE_WAYPOINTS: RouteWaypoint[] = [
  {
    id: 'workspace-origin',
    stepNumber: '01',
    label: 'Primary Workspace',
    badge: 'Workspace HQ',
    title: 'Capture ideas at the origin',
    description:
      'Start inside a dedicated personal or team workspace with clear membership roles and clean visual structure.',
    x: 88,
    y: 290,
    progress: 0.04,
  },
  {
    id: 'nested-pages',
    stepNumber: '02',
    label: 'Nested Pages',
    badge: 'Page Tree',
    title: 'Connect docs into living hierarchies',
    description:
      'Organize meeting notes, specs, and subpages in an infinitely nestable tree with breadcrumbs and favorites.',
    x: 255,
    y: 176,
    progress: 0.36,
  },
  {
    id: 'databases-kanban',
    stepNumber: '03',
    label: 'Databases & Kanban',
    badge: 'Task Flow',
    title: 'Route information into structured views',
    description:
      'Turn scattered notes into filterable tables and drag-and-drop Kanban boards backed by PostgreSQL.',
    x: 430,
    y: 220,
    progress: 0.68,
  },
  {
    id: 'team-collaboration',
    stepNumber: '04',
    label: 'Live Collaboration',
    badge: 'Team Sync',
    title: 'Arrive together with real-time clarity',
    description:
      'Share pages securely, discuss inline with threaded comments, search across everything, and collaborate live.',
    x: 596,
    y: 96,
    progress: 1,
  },
];

const ROUTE_PATH_D =
  'M 88 290 C 165 286, 175 170, 255 176 C 335 182, 345 245, 430 220 C 505 198, 520 96, 596 96';

function prefersReducedMotionQuery(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function AnimatedMapRoute() {
  const [reducedMotion, setReducedMotion] = useState<boolean>(prefersReducedMotionQuery);
  const [isPlaying, setIsPlaying] = useState<boolean>(() => !prefersReducedMotionQuery());
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    prefersReducedMotionQuery() ? ROUTE_WAYPOINTS.length - 1 : 0,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
      if (event.matches) {
        setIsPlaying(false);
        setActiveIndex(ROUTE_WAYPOINTS.length - 1);
      }
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    if (!isPlaying || reducedMotion) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % ROUTE_WAYPOINTS.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [isPlaying, reducedMotion]);

  const activeWaypoint = ROUTE_WAYPOINTS[activeIndex] ?? ROUTE_WAYPOINTS[0]!;
  const effectiveProgress = reducedMotion ? 1 : activeWaypoint.progress;
  const dashOffset = 1000 * (1 - effectiveProgress);

  const handleSelectWaypoint = (index: number) => {
    setActiveIndex(index);
    setIsPlaying(false);
  };

  const handleRestart = () => {
    setActiveIndex(0);
    if (!reducedMotion) {
      setIsPlaying(true);
    }
  };

  return (
    <section
      id="route"
      aria-labelledby="animated-route-heading"
      className="border-b border-line-subtle bg-sidebar/45 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <Badge variant="route" className="mb-3">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Connected Knowledge Route
            </Badge>
            <h2
              id="animated-route-heading"
              className="text-3xl font-bold tracking-tight text-ink sm:text-4xl"
            >
              Follow how ideas move across your workspace
            </h2>
            <p className="mt-3 text-base text-ink-secondary">
              Every document, nested subpage, task card, and team comment travels along one coherent
              knowledge map—never lost across disconnected apps.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!reducedMotion && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsPlaying((prev) => !prev)}
                leftIcon={
                  isPlaying ? (
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  )
                }
              >
                {isPlaying ? 'Pause route' : 'Play route'}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleRestart}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
              aria-label="Restart route progression"
            >
              Reset
            </Button>
          </div>
        </div>

        <div className="mt-10 grid items-center gap-8 lg:grid-cols-[1.35fr_1fr]">
          {/* Stylized Topographical Map & Animated SVG Route */}
          <div className="surface-card relative overflow-hidden shadow-elevated">
            <div className="artifact-header flex items-center justify-between px-4 py-2.5">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                Topographical Knowledge Graph
              </span>
              <span className="font-mono text-xs font-semibold text-accent-hover dark:text-accent">
                {activeWaypoint.stepNumber} / 0{ROUTE_WAYPOINTS.length}
              </span>
            </div>

            <div className="p-3 sm:p-5">
            <svg
              viewBox="0 0 680 380"
              role="img"
              aria-label={`Interactive knowledge route diagram currently highlighting ${activeWaypoint.label}`}
              className="h-auto w-full select-none"
            >
              <defs>
                <linearGradient id="wsRouteGradient" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="var(--accent-primary)" />
                  <stop offset="100%" stopColor="var(--accent-route)" />
                </linearGradient>
                <filter id="wsRouteGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Subtle Topographical Map Grid & Contours */}
              <g aria-hidden="true" stroke="var(--border-subtle)" strokeWidth="1" fill="none">
                {[85, 170, 255, 340, 425, 510, 595].map((x) => (
                  <line key={`v-${x}`} x1={x} y1="20" x2={x} y2="360" strokeDasharray="3 5" />
                ))}
                {[70, 145, 220, 295].map((y) => (
                  <line key={`h-${y}`} x1="24" y1={y} x2="656" y2={y} strokeDasharray="3 5" />
                ))}
                <ellipse cx="185" cy="240" rx="145" ry="95" opacity="0.65" />
                <ellipse cx="185" cy="240" rx="95" ry="60" opacity="0.5" />
                <ellipse cx="520" cy="140" rx="135" ry="88" opacity="0.65" />
                <ellipse cx="520" cy="140" rx="82" ry="52" opacity="0.5" />
              </g>

              {/* Base Inactive Route Track */}
              <path
                d={ROUTE_PATH_D}
                fill="none"
                stroke="var(--border-default)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray="6 6"
              />

              {/* Soft Glow Route Underlay */}
              <path
                d={ROUTE_PATH_D}
                fill="none"
                stroke="url(#wsRouteGradient)"
                strokeWidth="7"
                strokeLinecap="round"
                opacity="0.24"
                pathLength={1000}
                strokeDasharray="1000"
                strokeDashoffset={dashOffset}
                filter="url(#wsRouteGlow)"
                style={{
                  transition: reducedMotion ? 'none' : 'stroke-dashoffset 900ms var(--ease-standard)',
                }}
              />

              {/* Animated Active Route Line */}
              <path
                d={ROUTE_PATH_D}
                fill="none"
                stroke="url(#wsRouteGradient)"
                strokeWidth="3.5"
                strokeLinecap="round"
                pathLength={1000}
                strokeDasharray="1000"
                strokeDashoffset={dashOffset}
                data-testid="animated-route-path"
                style={{
                  transition: reducedMotion ? 'none' : 'stroke-dashoffset 900ms var(--ease-standard)',
                }}
              />

              {/* Waypoint Markers & Floating Map Labels */}
              {ROUTE_WAYPOINTS.map((wp, idx) => {
                const isReached = reducedMotion || idx <= activeIndex;
                const isCurrent = idx === activeIndex;
                const labelY = wp.y > 200 ? wp.y - 26 : wp.y + 34;

                return (
                  <g
                    key={wp.id}
                    className="cursor-pointer"
                    onClick={() => handleSelectWaypoint(idx)}
                  >
                    {isCurrent && (
                      <circle
                        cx={wp.x}
                        cy={wp.y}
                        r="16"
                        fill="var(--accent-route)"
                        className="route-beacon-pulse"
                      />
                    )}
                    <circle
                      cx={wp.x}
                      cy={wp.y}
                      r={isCurrent ? 9 : 7}
                      fill={isReached ? 'var(--accent-primary)' : 'var(--bg-canvas)'}
                      stroke={isCurrent ? 'var(--accent-route)' : 'var(--accent-primary)'}
                      strokeWidth="3"
                    />
                    <g transform={`translate(${wp.x}, ${labelY})`}>
                      <rect
                        x="-58"
                        y="-13"
                        width="116"
                        height="24"
                        rx="6"
                        fill="var(--bg-elevated)"
                        stroke={isCurrent ? 'var(--accent-primary)' : 'var(--border-subtle)'}
                        strokeWidth="1"
                      />
                      <text
                        x="0"
                        y="3"
                        textAnchor="middle"
                        fill="var(--text-primary)"
                        fontSize="11"
                        fontWeight="600"
                        fontFamily="Inter, sans-serif"
                      >
                        {wp.badge}
                      </text>
                    </g>
                  </g>
                );
              })}
            </svg>

            <div className="mt-2 flex items-center justify-between border-t border-line-subtle pt-3 text-xs text-ink-tertiary">
              <span>
                Active Destination:{' '}
                <strong className="font-semibold text-ink">{activeWaypoint.label}</strong>
              </span>
              <span className="font-mono">
                {reducedMotion ? 'Reduced motion · Static view' : isPlaying ? 'Live progression' : 'Paused'}
              </span>
            </div>
            </div>
          </div>

          {/* Accessible Interactive Route Milestone Cards */}
          <ul className="space-y-3" aria-label="Knowledge route milestones">
            {ROUTE_WAYPOINTS.map((wp, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <li key={wp.id}>
                  <button
                    type="button"
                    aria-current={isSelected ? 'step' : undefined}
                    onClick={() => handleSelectWaypoint(idx)}
                    className={cn(
                      'w-full rounded-lg border p-4 text-left transition-all duration-150',
                      isSelected
                        ? 'border-accent bg-canvas shadow-xs'
                        : 'border-line-subtle bg-canvas/60 hover:border-line-strong hover:bg-canvas',
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-accent-hover dark:text-accent">
                        <kbd className="kbd-key">{wp.stepNumber}</kbd>
                        WAYPOINT
                      </span>
                      <Badge variant={isSelected ? 'route' : 'neutral'}>{wp.badge}</Badge>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-ink">{wp.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {wp.description}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
