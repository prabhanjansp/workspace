# WorkSpace — Color Palette (Warm Stone & Terracotta)

WorkSpace uses a calm editorial **Warm Stone & Terracotta** design system tuned to eliminate harsh cobalt-blue UI chrome while maintaining strict readability across Light and Dark modes.

---

## 1. Light Mode Tokens (`:root`)

| Semantic Token | Hex / Value | Role | Contrast Notes |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#F7F5F0` | Primary Warm Stone viewport & landing background | Soft warm paper canvas |
| `--bg-sidebar` | `#F1EDE4` | Nested page tree, subtle panel backing | Subtle warm separation |
| `--bg-header-tint` | `#F4F0E8` | `.artifact-header` window bars & keyboard pills | Gentle warm frame chrome |
| `--bg-elevated` | `#FFFFFF` | Cards, interactive preview containers, popovers | Crisp contrast over `#F7F5F0` |
| `--bg-muted` | `#EBE6DC` | Secondary buttons & hover states | Warm sand neutral |
| `--text-primary` | `#1C1917` | Primary headings & editorial copy | Warm Espresso `> 14:1` vs `#F7F5F0` |
| `--text-secondary` | `#57534E` | Descriptions, body metadata, inactive links | `> 6.5:1` AA/AAA compliant |
| `--text-tertiary` | `#78716C` | Placeholders, timestamps, subtle captions | Grounded stone gray |
| `--border-subtle` | `#E4DFD5` | Card hairlines & divider lines | Warm sand hairline |
| `--border-default` | `#D6D0C4` | Input borders, `.kbd-key` outlines | Clean control boundary |
| `--accent-primary` | `#C25934` | Primary terracotta CTAs, active highlights | Signature terracotta accent |
| `--accent-hover` | `#A84826` | Hover fills & high-contrast accent badge ink | `> 4.9:1` on `#FAEAE4` |
| `--accent-soft` | `#FAEAE4` | Soft terracotta tint for active pills | Calm highlight fill |
| `--accent-foreground` | `#FFFFFF` | Primary button foreground ink | High contrast CTA ink |
| `--accent-route` | `#2F6F58` | Deep Sage Olive for route paths & live status | Earthy non-blue companion |

---

## 2. Dark Mode Tokens (`.dark`, `[data-theme='dark']`)

| Semantic Token | Hex / Value | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#111110` | Warm charcoal-obsidian canvas |
| `--bg-sidebar` | `#1B1917` | Warm dark stone panels & elevated cards |
| `--bg-header-tint` | `#22201D` | Dark `.artifact-header` frame chrome |
| `--bg-muted` | `#24211E` | Secondary button fills & hover surfaces |
| `--text-primary` | `#F5F2EB` | Warm parchment primary ink |
| `--text-secondary` | `#D6D3CD` | Secondary copy & labels |
| `--text-tertiary` | `#A8A29E` | Captions & metadata |
| `--border-subtle` | `#2E2B27` | Subtle stone card hairlines |
| `--border-default` | `#3F3A34` | Control borders & dark `.kbd-key` outlines |
| `--accent-primary` | `#DE734E` | Luminous terracotta accent for dark mode |
| `--accent-hover` | `#EA8562` | Brightened hover state preserving AA dark ink |
| `--accent-soft` | `rgba(222, 115, 78, 0.16)` | Soft terracotta pill surface |
| `--accent-foreground` | `#111110` | Dark ink over luminous `#DE734E` CTA fills (`> 5.5:1`) |
| `--accent-route` | `#5BB58F` | Muted emerald sage route stroke & live indicator |
