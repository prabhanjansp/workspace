# WorkSpace — Design System Architecture

**Token Source of Truth:** `frontend/src/styles/tokens.css`

---

## 1. Semantic Token Layers

WorkSpace separates raw palette values from semantic UI tokens so Light and Dark modes flip cleanly without hardcoding hex colors inside feature components:

- **Surface Tokens:** `--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--bg-sidebar`, `--bg-muted`
- **Text Tokens:** `--text-primary`, `--text-secondary`, `--text-tertiary`, `--text-inverse`
- **Border Tokens:** `--border-subtle`, `--border-default`, `--border-strong`
- **Accent & Semantic Tokens:** `--accent-primary` (Cobalt Indigo `#3B5BDB`), `--accent-route` (Teal Signal `#0D9488`), `--status-success`, `--status-warning`, `--status-danger`

---

## 2. Radius, Elevation & Motion

| Token | Value | Usage |
| :--- | :--- | :--- |
| `--radius-sm` | `6px` | Inline code badges, tags, checkboxes |
| `--radius-md` | `8px` | Buttons, inputs, menu items, sidebar rows |
| `--radius-lg` | `12px` | Cards, modals, popover panels |
| `--radius-xl` | `16px` | Landing preview frames, map route showcase |
| `--shadow-sm` | `0 1px 2px rgba(15, 23, 42, 0.05)` | Subtle raised cards |
| `--shadow-md` | `0 8px 24px -4px rgba(15, 23, 42, 0.08)` | Dropdowns, slash command menu, command palette |
| `--ease-standard` | `cubic-bezier(0.22, 1, 0.36, 1)` | Micro-transitions (`150ms`–`220ms`) |
