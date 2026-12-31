# ADR-009: Warm Stone & Terracotta Design System and Visual Asset Refresh

- **Date:** 2026-12-31
- **Status:** Accepted
- **Related Issue:** `#26`

## Context
During Phases 0–10, WorkSpace used a cool zinc and cobalt blue palette (`#2F4FDE` Light / `#5C7CFA` Dark) alongside cool teal accents (`#0D9488`). While structurally functional, the cool cobalt SaaS palette lacked warmth and distinctiveness on the public landing page and had minimal bespoke illustrative assets beyond the interactive map SVG.

## Problem
The platform needed:
1. Complete removal of the blue brand accent across light and dark themes in favor of the user-provided **Warm Stone & Terracotta** design tokens and **`Inter` / `JetBrains Mono`** font stack.
2. Higher visual craft and storytelling clarity across all landing sections without compromising Tailwind v3 compatibility, bundle size, WCAG AA contrast, or offline/reduced-motion behavior.

## Options Considered
1. **Migrate `frontend` to Tailwind CSS v4 (`@theme`, `@utility`) immediately.**
   - *Rejected for this step:* Migrating major CSS build pipelines mid-roadmap risks subtle utility regressions across 12 UI modules when Tailwind v3.4.17 already supports semantic CSS variables and `@layer utilities`.
2. **Adopt the Warm Stone & Terracotta token system natively inside `tokens.css` + Tailwind v3 `@layer utilities` (`surface-card`, `artifact-header`, `kbd-key`) paired with static curated Web visual assets.**
   - *Selected:* Delivers the exact requested color tokens, surface treatments, and font hierarchy globally across every screen while preserving zero breaking changes.

## Decision
1. Redefined `frontend/src/styles/tokens.css` using `#F7F5F0` / `#C25934` / `#A84826` (Light) and `#111110` / `#1B1917` / `#DE734E` (Dark), paired with Earthy Sage Olive (`#2F6F58` / `#5BB58F`) for route and live telemetry states.
2. Added `--accent-foreground` (`#FFFFFF` light, `#111110` dark) so luminous dark-mode terracotta (`#DE734E`) buttons meet WCAG AA (`> 5.5:1`) contrast automatically.
3. Configured `Inter` and `JetBrains Mono` in `frontend/index.html`, `tokens.css`, `globals.css`, and `tailwind.config.ts`.
4. Created three bespoke raster illustrations stored in `frontend/public/assets/` (and archived in `docs/design/artifacts/`): `hero-studio-illustration.jpg`, `cover-warm-terracotta.jpg`, and `collaboration-nodes-visual.jpg`.

## Consequences
- **Positive:** Immediate visual upgrade across the public landing page, auth pages, and authenticated workspace views with zero cobalt-blue UI chrome and crisp Dark/Light mode parity.
- **Negative:** Adds ~1.5 MB of static JPEG media in `frontend/public/assets/`, mitigated cleanly via browser image caching and `loading="lazy"` on below-the-fold assets.
