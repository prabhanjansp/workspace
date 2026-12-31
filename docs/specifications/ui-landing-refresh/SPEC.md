# UI & Landing Page Refresh Specification (`Warm Stone & Terracotta`)

## 1. Phase Overview
- **Milestone Name:** UI & Landing Page Refresh (`Warm Stone & Terracotta`)
- **Version:** `0.11.1`
- **Objective:** Replace the legacy cool cobalt-blue SaaS accent palette with the user-specified Warm Stone & Terracotta design tokens and `Inter` / `JetBrains Mono` typography while elevating the public landing page with custom editorial visual assets and updated platform storytelling.
- **Scope:** Design tokens (`tokens.css`, `globals.css`, `tailwind.config.ts`, `index.html`), shared UI primitives (`Button`, `Badge`, `Card`, `Logo`, `SystemStatusPill`, `PageIcon`), public landing & auth/status layouts (`HeroSection`, `LandingHeader`, `AnimatedMapRoute`, `FeatureShowcase`, `InteractivePreview`, `HowItWorksAndFooter`, `AuthLayout`, `FoundationStatusPage`), generated artwork (`frontend/public/assets/`), automated tests (`LandingPage.test.tsx`, `e2e/landing.spec.ts`), and design governance docs.
- **Expected Outcome:** Cohesive editorial branding across Light (`#F7F5F0` / `#C25934`) and Dark (`#111110` / `#DE734E`) modes with zero stale Phase 0 copy and verified unit, build, and Playwright browser checks.
- **Dependencies:** Built cleanly from `develop` (`71be02f`, Phase 10 baseline).

---

## 2. Functional Requirements
1. **Warm Stone & Terracotta Token System:** Replace `--accent-primary: #2f4fde` / `#5c7cfa` and `--accent-route: #0d9488` / `#2dd4bf` globally with Light (`#F7F5F0` canvas, `#C25934` accent, `#A84826` hover, `#2F6F58` sage route) and Dark (`#111110` canvas, `#1B1917` surface, `#DE734E` accent, `#EA8562` hover, `#5BB58F` route) tokens paired with `--accent-foreground` (`#FFFFFF` / `#111110`).
2. **Typography & Artifact Surface Primitives:** Load `Inter` and `JetBrains Mono`, bind `font-sans` / `font-mono` variables across Tailwind & CSS, and provide `.surface-card`, `.artifact-header`, `.kbd-key`, `.bg-hero-grid`, `.custom-scrollbar`, and `.animate-fade-in`.
3. **Bespoke Visual Assets & Hero Upgrade:** Showcase generated editorial artwork (`hero-studio-illustration.jpg`, `cover-warm-terracotta.jpg`, `collaboration-nodes-visual.jpg`), quick-shortcut keycaps, live collaborator badges, and remove stale `"Phase 0 Foundation"` copy across public pages.

---

## 3. Technical Architecture
- Semantic CSS variables defined in [tokens.css](../../../frontend/src/styles/tokens.css) drive Tailwind semantic colors in [tailwind.config.ts](../../../frontend/tailwind.config.ts) (`canvas`, `sidebar`, `header`, `elevated`, `muted`, `ink.*`, `line.*`, `accent.*`, `status.*`).
- Theme initialization and toggle state in `useThemeStore` sets both `[data-theme="dark"]` and `.dark` on `document.documentElement`, ensuring CSS custom properties and Tailwind `dark:*` variants stay synchronized.

---

## 4. Database Specification
No database schema changes or migrations are required for this UI & Landing Page Refresh milestone.

---

## 5. API Specification
No REST or WebSocket API contracts were modified. Public landing telemetry (`SystemStatusPill`) continues polling `GET /api/v1/health`.

---

## 6. Frontend Specification
- **Shared Primitives Updated:** `Button.tsx` (accessible `--accent-foreground`), `Badge.tsx` (WCAG AA `--accent-hover` on `--accent-soft` in Light mode), `Card.tsx` (`rounded-[0.875rem]` surface styling), `Logo.tsx` (theme-reactive terracotta + sage route mark), `SystemStatusPill.tsx` (`Static Preview`), `PageIcon.tsx` (`COVER_PRESETS` led by `preset:terracotta` while keeping `preset:indigo` backwards-compatible).
- **Landing Modules Enhanced:** `LandingHeader.tsx`, `HeroSection.tsx`, `AnimatedMapRoute.tsx`, `FeatureShowcase.tsx`, `InteractivePreview.tsx`, `HowItWorksAndFooter.tsx`, plus matching visual framing in `AuthLayout.tsx` and `FoundationStatusPage.tsx`.
- **Accessibility & Reduced Motion:** Maintains `aria-current="step"`, interactive HTML waypoint fallbacks, contrast ratio `>= 4.9:1` on accent pills and `>= 5.5:1` on dark CTAs, and strict `@media (prefers-reduced-motion: reduce)` animation suppression.

---

## 7. Backend Specification
No backend code modifications required. Backend `tsc --noEmit` and ESLint checks continue passing cleanly.

---

## 8. Security Considerations
- External font requests use `https://fonts.googleapis.com` and `https://fonts.gstatic.com` (fallback stacks prevent rendering hangs offline).
- No third-party runtime JavaScript libraries or unsafe DOM sinks (`dangerouslySetInnerHTML`) added.

---

## 9. Testing Specification
- **Vitest (`frontend`):** Updated `frontend/src/__tests__/LandingPage.test.tsx` to verify asset rendering (`hero-studio-illustration.jpg`, `cover-warm-terracotta.jpg`, `collaboration-nodes-visual.jpg`), interactive Document checklist counter transitions (`2/3 Done` -> `3/3 Done`), Table/Kanban tabs, and dual `data-theme="dark"` + `.dark` class toggling. Latest post-edit run: **12/12 files, 26/26 tests passed**.
- **Playwright E2E:** Added `e2e/landing.spec.ts` verifying desktop Chromium rendering, decoded `naturalWidth > 0` across all 3 assets, Light (`rgb(247, 245, 240)`) & Dark (`rgb(17, 17, 16)`) computed styles, checklist/Kanban/Table interactions, and map route selection. Latest post-edit run against `e2e/landing.spec.ts`: **1/1 passed**.

---

## 10. Performance Considerations
- Artwork dimensions (`1344x756`, `1152x864`) saved as progressive JPEG (`405 KB`–`573 KB`); above-the-fold hero images load eagerly while below-the-fold collaboration illustration uses `loading="lazy"`.
- Zero new npm runtime packages; Vite production CSS output stays `43.13 kB` (`8.83 kB` gzip) with zero chunk warnings.

---

## 11. Dependencies
- Added: None (zero npm package additions or lockfile changes).

---

## 12. Implementation Summary
- **Created:** `frontend/public/assets/*.jpg`, `docs/design/artifacts/*.jpg`, `public/screenshots/*.png`, `e2e/landing.spec.ts`, `docs/decisions/ADR-009-warm-stone-terracotta-design-system.md`, `docs/specifications/ui-landing-refresh/SPEC.md`, `docs/releases/ui-landing-refresh-completion-report.md`.
- **Modified:** `frontend/index.html`, `frontend/tailwind.config.ts`, `frontend/src/styles/tokens.css`, `frontend/src/styles/globals.css`, `frontend/src/components/ui/{Button,Badge,Card}.tsx`, `frontend/src/components/common/{Logo,SystemStatusPill}.tsx`, `frontend/src/features/pages/PageIcon.tsx`, `frontend/src/features/auth/AuthLayout.tsx`, `frontend/src/features/system/FoundationStatusPage.tsx`, `frontend/src/features/landing/{LandingHeader,HeroSection,AnimatedMapRoute,FeatureShowcase,InteractivePreview,HowItWorksAndFooter}.tsx`, `frontend/src/__tests__/LandingPage.test.tsx`, `docs/design/{color-palette,typography,design-system,landing-page-design}.md`, `README.md`, `CHANGELOG.md`, `PROJECT_STATUS.md`.

---

## 13. Deployment and Configuration
No new environment variables or migrations required. Static `frontend/public/assets/*.jpg` files copy directly into `frontend/dist/assets/` during `vite build`.

---

## 14. Learning Summary
- How `--accent-foreground` pairing prevents WCAG contrast failures when transitioning from dark light-mode terracotta (`#C25934`) to bright dark-mode terracotta (`#DE734E`).
- How Tailwind v3 `@layer utilities` bridges CSS-first design systems without risky framework upgrades.
- Why automated E2E image checks should scroll `loading="lazy"` assets into view before asserting `complete && naturalWidth > 0`.

---

## 15. Acceptance Criteria Checklist
- [x] Warm Stone (`#F7F5F0` / `#111110`) & Terracotta (`#C25934` / `#DE734E`) theme applied globally.
- [x] `Inter` & `JetBrains Mono` typography and Artifact CSS utilities implemented cleanly.
- [x] Bespoke landing artwork created and verified visually across Light, Dark, and Mobile viewports.
- [x] TypeScript, ESLint, Vitest unit/component tests, Vite production build, and Playwright landing E2E checks passed.

---

## 16. Release Information
- **Version:** `0.11.1`
- **Git Branch:** `feature/landing-ui-refresh`
- **Related Issue:** `#26`
- **Target Branch:** `develop`
