# WorkSpace — Design System Architecture

**Token Source of Truth:** `frontend/src/styles/tokens.css` & `frontend/src/styles/globals.css`

---

## 1. Semantic Token & Utility Layers

WorkSpace separates raw **Warm Stone & Terracotta** palette values from semantic UI tokens so Light and Dark modes (`data-theme="dark"` and `.dark`) switch cleanly without hardcoded color classes inside feature modules:

- **Surface Tokens:** `--bg-canvas` (`#F7F5F0`), `--bg-sidebar` (`#F1EDE4`), `--bg-header-tint` (`#F4F0E8`), `--bg-elevated` (`#FFFFFF`), `--bg-muted` (`#EBE6DC`)
- **Text Tokens:** `--text-primary` (`#1C1917`), `--text-secondary` (`#57534E`), `--text-tertiary` (`#78716C`), `--text-inverse`
- **Border Tokens:** `--border-subtle` (`#E4DFD5`), `--border-default` (`#D6D0C4`), `--border-strong` (`#A8A29E`)
- **Accent & Semantic Tokens:** `--accent-primary` (`#C25934` / `#DE734E` dark), `--accent-hover` (`#A84826` / `#EA8562` dark), `--accent-foreground`, `--accent-route` (`#2F6F58` / `#5BB58F` dark), `--status-success`, `--status-warning`, `--status-danger`
- **Composed Utility Primitives:** `.surface-card`, `.artifact-header`, `.kbd-key`, `.custom-scrollbar`, `.animate-fade-in`, `.bg-hero-grid`

---

## 2. Radius, Elevation & Motion

| Token | Value | Usage |
| :--- | :--- | :--- |
| `--radius-sm` | `6px` | Inline code badges, tags, checkboxes, `.kbd-key` |
| `--radius-md` | `8px` | Buttons, inputs, menu items, sidebar rows |
| `--radius-lg` | `12px` | Modals, popover panels (`0.875rem` on `.surface-card`) |
| `--radius-xl` | `16px` | Landing preview frames, map route showcase |
| `--shadow-sm` | `0 1px 2px rgba(28, 25, 23, 0.04)` | Subtle Warm Stone raised cards |
| `--shadow-md` | `0 10px 28px -6px rgba(28, 25, 23, 0.09)` | Popovers, landing showcase frames, command palette |
| `--ease-standard` | `cubic-bezier(0.22, 1, 0.36, 1)` | Micro-transitions (`150ms`–`220ms`) |
