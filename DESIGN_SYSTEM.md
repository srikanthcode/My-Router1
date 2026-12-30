# ProRouter Design System (Matte Enterprise Tokens)

Defined in `apps/web/app/globals.css`.

## Matte Dark Theme (`html` / `html.dark`)
| Role | CSS Variable | Value |
| --- | --- | --- |
| Page background | `--color-ink` | `#0D0F12` |
| Main surface | `--color-panel` / `--color-ink2` | `#13161A` |
| Elevated surface | `--color-panel2` | `#191D23` |
| Hover surface | `--color-hover` | `#20252D` |
| Selected surface | `--color-selected` | `#222C40` |
| Subtle divider | `--color-line` | `#262B33` |
| Strong border | `--color-line2` | `#3A424F` |
| Primary text | `--color-fg` | `#F2F4F7` |
| Secondary text | `--color-mut` | `#C1C9D4` |
| Muted text | `--color-mut2` | `#9BA7B7` |
| Brand accent | `--color-accent` | `#86A8FF` |
| Success | `--color-good` | `#53D99A` |
| Warning / Offer | `--color-warn` | `#F5BC62` |
| Error | `--color-bad` | `#FF818E` |

## Light Theme (`html.light`)
| Role | CSS Variable | Value |
| --- | --- | --- |
| Page background | `--color-ink` | `#F8F9FB` |
| Main surface | `--color-panel` | `#FFFFFF` |
| Secondary surface | `--color-panel2` / `--color-ink2` | `#F3F5F8` |
| Hover surface | `--color-hover` | `#F1F4F8` |
| Selected surface | `--color-selected` | `#E8EEF9` |
| Divider | `--color-line` | `#E5E9EF` |
| Strong border | `--color-line2` | `#CBD2DC` |
| Primary text | `--color-fg` | `#111827` |
| Secondary text | `--color-mut` | `#475569` |
| Muted text | `--color-mut2` | `#64748B` |
| Brand accent | `--color-accent` | `#2457D6` |
| Success | `--color-good` | `#147A4B` |
| Warning / Offer | `--color-warn` | `#945600` |
| Error | `--color-bad` | `#BE123C` |

## Typography & Table Rules
- UI font: `Inter` (`--font-sans`), base `14px` / `1.5`.
- Technical font: `JetBrains Mono` (`--font-mono`) with `tabular-nums` for numbers and IDs.
- Model table uses semantic `<colgroup>` + `table-fixed`:
  - `Model`: `36%` (`lg`), `38%` (`md`)
  - `Context`: `9%` (`lg`), `10%` (`md`)
  - `Input / 1M`: `11%` (`lg`), `12%` (`md`)
  - `Output / 1M`: `11%` (`lg`), `12%` (`md`)
  - `Capabilities`: `16%` (`lg+`, 2 labels + `+N`)
  - `Actions`: `17%` (`lg`), `28%` (`md`, Compare + cURL + `Chat →` `min-w-[76px] h-[34px]`)
