# WorkSpace — Public Landing Page & Animated Map Route Specification

- **Implemented Component:** `frontend/src/features/landing/`
- **Visual Theme:** Warm Stone & Terracotta (`#F7F5F0` / `#C25934` light, `#111110` / `#DE734E` dark)
- **Typography:** `Inter` + `JetBrains Mono`
- **Generated Visual Assets (`frontend/public/assets/` & `docs/design/artifacts/`):**
- `hero-studio-illustration.jpg` (4:3 Hero Workspace Topology artwork)
- `cover-warm-terracotta.jpg` (16:9 Document Page Cover banner)
- `collaboration-nodes-visual.jpg` (16:9 Connected Collaboration ecosystem diagram)

---

## 1. Visual Concept & Storytelling Goal

The WorkSpace landing page introduces a calm, structured editorial productivity platform without copying Notion's proprietary illustrations or falling back on generic blue SaaS chrome. Its signature storytelling anchor is the **Animated Map Route Visualization**, showing how ideas flow seamlessly from capture through nested pages, relational databases, and real-time team collaboration.

---

## 2. Page Section Breakdown (Sections 1–8)

1. **Header Navigation (`LandingHeader.tsx`):** Sticky frosted Warm Stone header (`64px`) with dynamic SVG `Logo`, anchor links (`Knowledge Route`, `Features`, `Interactive Preview`, `How It Works`), keyboard shortcut pill (`⌘K`), `SystemStatusPill`, `ThemeToggle`, and `Sign in` / `Get Started` actions.
2. **Hero Section (`HeroSection.tsx`):**
   - Subtle architectural `.bg-hero-grid` paper background with restrained warm terracotta radial wash.
   - Asymmetric two-column upper band: editorial headline (*"Your knowledge. Your workspace. Your way."*), dual CTAs (`Get Started`, `Try Interactive Sandbox`), keyboard hints (`.kbd-key` for `⌘K`, `/`, `Ctrl+S`), paired with the bespoke **`hero-studio-illustration.jpg`** inside a `.surface-card` frame.
   - Full-width interactive miniature workspace frame below featuring `.artifact-header` window chrome, collaborator presence pills, nested sidebar tree, custom **`cover-warm-terracotta.jpg`** document cover banner, checklist preview, and slash-command palette hint.
3. **Animated Map Route Visualization (`AnimatedMapRoute.tsx`):**
   - Styled inside `.surface-card` + `.artifact-header` (`Topographical Knowledge Graph`, step telemetry).
   - Clean topographical contour rings in `--border-subtle`, crisp custom SVG cubic-Bezier route path (`--accent-primary` terracotta `#C25934` -> `--accent-route` deep sage `#2F6F58`), soft glow halo, and 4 interactive waypoint nodes.
   - Accessible interactive waypoint cards beside the SVG with `.kbd-key` indices (`01`–`04`) and strict `prefers-reduced-motion` static fallback.
4. **Feature Showcase (`FeatureShowcase.tsx`):** Six `.surface-card` module cards (`Block Engine`, `Security & RBAC`, `Structured Views`, `Hierarchy`, `Discovery`, `Live Sync`) with `.kbd-key` shortcuts and non-blue semantic accent badges.
5. **Interactive Product Preview (`InteractivePreview.tsx`):** Wrapped in `.surface-card` + `.artifact-header` frame allowing visitors to toggle live Document checklist counts, filter **Database Table** rows, and advance **Kanban Board** cards directly on the landing page.
6. **How It Works & Why WorkSpace (`HowItWorksAndFooter.tsx`):** Three architectural onboarding steps (`01`–`03`) followed by a showcase panel combining the 5 core engineering pillars with **`collaboration-nodes-visual.jpg`**.
7. **Final CTA & Footer:** Direct registration & system health callout plus structured footer links including `github.com/prabhanjansp/workspace`.
