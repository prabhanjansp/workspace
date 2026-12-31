# WorkSpace — Responsive Design Specification

## Breakpoints
- **Mobile:** `< 640px` (`sm`) — Single column, bottom/slide-over drawer sidebar, touch-friendly `44px` tap targets.
- **Tablet:** `640px – 1023px` (`md`) — Collapsible overlay sidebar, 2-column landing grids, horizontal scroll wrappers for wide database tables.
- **Desktop:** `>= 1024px` (`lg` / `xl`) — Persistent docked `260px` sidebar + centered `720px` editor + optional `340px` right comments drawer.

## Landing Page & Animated Map Route Adaptation
- Desktop: Side-by-side route SVG canvas (`60%`) + interactive stage details (`40%`).
- Tablet/Mobile: Stacked route SVG canvas (`viewBox` scales cleanly with zero horizontal overflow) above compact step cards; labels remain readable (`>= 12px` effective scale).
