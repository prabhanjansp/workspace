# WorkSpace — Reusable Component Library Specification

Every primitive lives in `frontend/src/components/ui/` and wraps Radix UI primitives where complex keyboard/focus management is needed.

---

## Core Primitives

### 1. `Button`
- **Purpose:** Primary, secondary, ghost, and destructive actions.
- **Variants:** `primary`, `secondary`, `ghost`, `outline`, `danger`.
- **Sizes:** `sm` (`32px`), `md` (`38px`), `lg` (`44px`), `icon` (`36x36px`).
- **Props:** `variant`, `size`, `isLoading`, `leftIcon`, `rightIcon`, plus native button attributes.
- **States:** Default, Hover, Active (`scale(0.99)`), Focus-visible (`2px` accent ring), Disabled (`opacity-50`), Loading (accessible spinner + `aria-busy`).
- **Accessibility:** Supports keyboard activation (`Enter`/`Space`), preserves button label width during loading.

### 2. `Badge`
- **Purpose:** Status indicators (autosave state, role badges `OWNER`/`EDITOR`, Kanban tags, Phase tags).
- **Variants:** `neutral`, `accent`, `success`, `warning`, `danger`, `outline`.
- **Props:** `variant`, `dot` (optional live pulse dot), `children`.

### 3. `Card`
- **Purpose:** Feature cards, database Kanban cards, settings panels, auth forms.
- **Variants:** `default` (subtle border), `elevated` (border + shadow), `interactive` (hover border lift).

### 4. `Input` & `Field` (Phase 1 expansion)
- **Purpose:** Accessible text, email, password, and search inputs with inline validation message wiring (`aria-describedby`, `aria-invalid`).

### 5. `Dialog` / `Modal` & `CommandPalette` (Radix Dialog)
- **Purpose:** Workspace creation, Sharing modal, `Cmd+K` search palette.
- **Interactions:** Escape to close, focus trapping, scroll lock, backdrop click dismissal.

### 6. `ThemeToggle`
- **Purpose:** Instant light/dark mode toggle persisted via Zustand + `localStorage` and applied via `data-theme="dark"` + `class="dark"` on `<html>`.
- **Accessibility:** `aria-label` dynamically reflects next mode; `aria-pressed` or explicit icon tooltip.
