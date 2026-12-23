# ProRouter Design System

## Design Tokens (`apps/web/app/globals.css`)

### Light Theme (`:root` / `[data-theme="light"]`)
- **Primary Background (`--bg-ink`)**: `#FFFFFF`
- **Secondary Background (`--bg-ink2` / `--bg-panel2`)**: `#F8F9FB`
- **Elevated Surface (`--bg-panel`)**: `#FFFFFF`
- **Primary Text (`--fg`)**: `#101828`
- **Secondary Text (`--mut`)**: `#475467`
- **Muted Text (`--mut2`)**: `#667085`
- **Borders (`--line`, `--line2`)**: `#E4E7EC`, `#D0D5DD`
- **Brand Accent (`--accent`, `--accent2`)**: `#2458D3`, `#1D47B0`
- **Status (`--good`, `--warn`, `--bad`)**: `#067647`, `#B54708`, `#B42318`

### Dark Theme (`[data-theme="dark"]` & `prefers-color-scheme: dark` when `system`)
- **Primary Background (`--bg-ink`)**: `#0D0F12`
- **Secondary Background (`--bg-ink2`)**: `#111419`
- **Elevated Surface (`--bg-panel`)**: `#171B21`
- **Primary Text (`--fg`)**: `#F2F4F7`
- **Secondary Text (`--mut`)**: `#B0B8C4`
- **Muted Text (`--mut2`)**: `#8B95A5`
- **Borders (`--line`, `--line2`)**: `#292F38`, `#363E4A`
- **Brand Accent (`--accent`, `--accent2`)**: `#7095FF`, `#8CA9FF`
- **Status (`--good`, `--warn`, `--bad`)**: `#47C98A`, `#E8AD57`, `#F97066`

## Typography & Scales
- UI sans-serif + dedicated monospace (`--font-mono`) for API keys, canonical model slugs, endpoints, and pricing numerals (`tabular-nums`).
- 4px spacing scale across padding, gaps, and layout rhythm.
- Transitions restrained to 120–200ms color/border changes; prefers-reduced-motion respected.

## Shared Components (`apps/web/components/`)
- `PublicNav.tsx`, `Footer.tsx`, `PublicShell.tsx` (`PageHeader` with `actions` slot), `DashboardShell.tsx`
- `ThemeToggle.tsx` (`light | dark | system` synced across tabs via `localStorage` key `prorouter-theme`)
- `ui.tsx`: `Button`, `IconButton`, `CopyButton`, `Badge`, `Card`, `Input`, `Select`, `Skeleton`, `EmptyState`, `Modal`, `Breadcrumbs`, `ToastProvider`
- `ModelsTable.tsx`: desktop data table + responsive mobile cards + 4-model compare selector
