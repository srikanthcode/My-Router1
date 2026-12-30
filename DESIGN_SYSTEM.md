# ProRouter Design System

Centralized semantic tokens defined in `apps/web/app/globals.css`.

## Color Palette

### Dark Theme (Default `html` / `html.dark`)
| Token | CSS Variable | Value | Usage |
| --- | --- | --- | --- |
| Background | `--color-ink` | `#0B0D12` | Page canvas |
| Surface | `--color-panel` / `--color-ink2` | `#12161E` | Cards, panels, code blocks |
| Elevated Surface | `--color-panel2` | `#1A202B` | Menus, hover rows, active pills |
| Hover Surface | `--color-hover` | `#222B38` | Interactive hover surface |
| Border | `--color-line` | `#303846` | Primary hairline borders |
| Primary Text | `--color-fg` | `#F4F7FB` | Headings, body, primary values |
| Secondary Text | `--color-mut` | `#C0CAD9` | Descriptions, labels |
| Muted Text | `--color-mut2` | `#9AA9BE` | Metadata, IDs, captions |
| Brand Accent | `--color-accent` | `#82A7FF` | Primary CTAs, links, focus rings |
| Success | `--color-good` | `#4ADE80` | Active, free, live indicators |
| Warning | `--color-warn` | `#FBBF24` | Attention, missing key |
| Error | `--color-bad` | `#FB7185` | Errors, revoked states |

### Light Theme (`html.light`)
| Token | CSS Variable | Value | Usage |
| --- | --- | --- | --- |
| Background | `--color-ink` | `#F8FAFC` | Page canvas |
| Surface | `--color-panel` | `#FFFFFF` | Cards, panels |
| Elevated Surface | `--color-panel2` / `--color-ink2` | `#F1F5F9` | Subtle wells, code blocks |
| Hover Surface | `--color-hover` | `#EDF2F7` | Interactive hover surface |
| Border | `--color-line` | `#E2E8F0` | Hairline borders |
| Primary Text | `--color-fg` | `#0F172A` | Headings, body, primary values |
| Secondary Text | `--color-mut` | `#475569` | Descriptions, labels |
| Muted Text | `--color-mut2` | `#64748B` | Metadata, IDs, captions |
| Brand Accent | `--color-accent` | `#2457DB` | Primary CTAs, links, focus rings |
| Success | `--color-good` | `#15803D` | Active, free, live indicators |
| Warning | `--color-warn` | `#92400E` | Attention, missing key |
| Error | `--color-bad` | `#BE123C` | Errors, revoked states |

## Typography
- **UI Sans:** `Inter` (`--font-sans`), base `14px`, line-height `1.5`.
- **Technical Mono:** `JetBrains Mono` (`--font-mono`) with `tabular-nums` on prices, context windows, and counts.
- **Scale:**
  - Model name: `15px` semibold
  - Model ID / Badges / Eyebrows: `12px` mono
  - Table headers & values: `13px–14px`
  - Page heading: `24px–30px` (`text-2xl sm:text-3xl`)

## Radii & Focus
- Small controls: `6px` (`--radius-md`)
- Buttons/inputs: `8px` (`--radius-lg`)
- Cards: `10px–12px` (`--radius-xl`, `--radius-2xl`)
- Focus ring: `2px solid var(--color-accent)` with `2px` offset (`:focus-visible`).
- Motion respects `@media (prefers-reduced-motion: reduce)`.
