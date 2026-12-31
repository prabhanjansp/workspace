# WorkSpace — Accessibility (WCAG 2.1 AA) Guidelines

1. **Color Contrast:** Minimum `4.5:1` for body text, `3:1` for large headings and UI icons/borders in both Light and Dark themes.
2. **Keyboard Navigation:** All interactive elements (`Button`, `ThemeToggle`, sidebar tree nodes, slash command items, map route waypoint buttons) are reachable via `Tab`, operable with `Enter`/`Space`, and show a visible `:focus-visible` ring.
3. **Reduced Motion (`prefers-reduced-motion: reduce`):**
   - CSS `@media (prefers-reduced-motion: reduce)` disables route drawing loops, pulsing markers, and smooth scrolling.
   - `AnimatedMapRoute` renders the complete connected route immediately in a clean static state and exposes a manual **Play / Pause** toggle so users are always in control.
4. **Screen Readers:** Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<footer>`), `aria-hidden="true"` on purely decorative map grid lines, and accessible milestone descriptions in HTML outside the decorative SVG paths so information never depends solely on animation.
