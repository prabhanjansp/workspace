# WorkSpace — Typography System

WorkSpace pairs crisp geometric UI sans-serif typography with clean developer monospace styling across editor blocks, shortcuts, and system telemetry.

---

## 1. Font Families

- **UI & Primary Reading (`--font-sans`):** `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- **Code, Shortcuts & Database Metadata (`--font-mono`):** `JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`

Fonts are loaded via Google Fonts in `frontend/index.html` with `preconnect` hints and graceful system font fallbacks for offline testing and instant first-paint rendering, with `-webkit-font-smoothing: antialiased` enabled globally.

---

## 2. Type Scale

| Token / Class | Size | Line Height | Weight | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `Hero Display` | `48px–54px` | `1.08` | `700` (`-0.025em`) | Landing page hero headline |
| `H1` | `30px` | `1.25` | `700` (`-0.02em`) | Section headers & workspace page titles |
| `H2` | `24px` | `1.3` | `600` (`-0.015em`) | Feature section headings & in-app panels |
| `H3` | `18px` | `1.35` | `600` | Cards, Kanban columns, sidebar headers |
| `Body UI` | `15px–16px` | `1.65` | `400` | Paragraphs, rich-text block canvas |
| `Caption / Meta` | `12px–13px` | `1.4` | `500` | Breadcrumbs, timestamps, `.kbd-key` hints |
| `Code / Shortcut` | `11px–13.5px` | `1.5` | `400–600` | Inline code, fenced code blocks, `.kbd-key`, API routes |
