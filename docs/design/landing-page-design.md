# WorkSpace — Public Landing Page & Animated Map Route Specification

**Implemented Component:** `frontend/src/features/landing/`

---

## 1. Visual Concept & Storytelling Goal

The WorkSpace landing page introduces a calm, structured productivity platform without copying Notion's proprietary illustrations. Its centerpiece is the **Animated Map Route Visualization**, illustrating how fragmented ideas travel from an initial spark through structured notes, relational databases, and team collaboration into a unified knowledge hub.

---

## 2. Page Section Breakdown (Sections 1–8)

1. **Header Navigation:** Minimal sticky topbar (`64px`) with WorkSpace compass/grid mark, anchor links (`Route`, `Features`, `Preview`, `Workflow`), `ThemeToggle`, live System Status badge, and `Get Started` CTA.
2. **Hero Section:**
   - Headline: *"Your knowledge. Your workspace. Your way."*
   - Supporting Copy: *"Bring your ideas, notes, tasks and collaboration together in one organized workspace."*
   - Primary CTA: `Get Started` | Secondary CTA: `Explore Features`
   - Right/Below Preview: Crisp elevated miniature workspace frame showing a nested sidebar, document title, checklist block, and status pill.
3. **Animated Map Route Visualization (`AnimatedMapRoute.tsx`):**
   - **Visual Style:** Clean stylized topographical grid + subtle contour rings in `--border-subtle`, crisp custom SVG cubic-Bezier route path, soft glow halo (`--accent-primary` -> `--accent-route`), and 4 interactive waypoint nodes.
   - **Waypoints & Progression:**
     1. **Origin Workspace** (*"Capture Ideas"*) — Route draws out from the home node.
     2. **Nested Pages** (*"Structure Knowledge"*) — Intermediate waypoint illuminates with floating page badge.
     3. **Databases & Kanban** (*"Connect Projects"*) — Second waypoint reveals sprint/task card badge.
     4. **Team Collaboration** (*"Ship Together"*) — Final destination node pulses gently before smoothly resetting.
   - **Implementation Strategy:** Pure lightweight custom SVG + CSS `stroke-dasharray` / `stroke-dashoffset` + React state synchronization (~3 KB, zero heavy GIS library overhead).
   - **Accessibility & Reduced Motion:** Respects `@media (prefers-reduced-motion: reduce)`, includes an explicit Pause/Play toggle, and renders interactive waypoint buttons in accessible HTML beside the map so no meaning is locked inside SVG animation.
4. **Feature Showcase (6 Cards):** Block Editor, Workspace Management, Database & Kanban Views, Nested Knowledge Management, Real-Time Collaboration, Full-Text Search.
5. **Interactive Product Preview:** Live client-side tabbed mini-workspace preview allowing visitors to switch between **Document Blocks**, **Database Table**, and **Kanban Board** views right on the landing page without signing up.
6. **How It Works (3 Steps):** 1. Create your workspace -> 2. Organize your knowledge -> 3. Collaborate and manage projects.
7. **Why WorkSpace:** Highlights organized information, flexible editing, centralized knowledge, structured databases, and role-safe collaboration.
8. **Final CTA & Footer:** Callout banner + structured footer links (Product, Documentation, GitHub, Privacy, Terms, Contact).
