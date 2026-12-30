# Accessibility Report (WCAG 2.2 AA Targets)

## Improvements Implemented
- **Color Contrast Tokens (`globals.css`):**
  - Dark theme: `#F4F7FB` primary / `#C0CAD9` secondary / `#9AA9BE` muted on `#0B0D12` / `#12161E` surfaces.
  - Light theme: `#0F172A` primary / `#475569` secondary / `#64748B` muted on `#F8FAFC` / `#FFFFFF` surfaces.
  - Semantic status accents updated (`#4ADE80` / `#FBBF24` / `#FB7185` dark; `#15803D` / `#92400E` / `#BE123C` light).
- **Typography Floor:** Upgraded model names (`15px`), model IDs (`12px`), offer/access badges (`12px`), and section eyebrows (`12px`) to eliminate sub-`11px` labels in `ModelsTable.tsx` and `PublicShell.tsx`.
- **Keyboard & Focus:** Global `:focus-visible` uses a `2px solid var(--color-accent)` outline with `2px` offset; `Escape` closes dropdowns and modals (`PublicNav.tsx`, `LaunchOfferModal.tsx`).
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` suppresses animations and transitions globally.
- **Native Color Scheme:** `html` sets `color-scheme: dark` and `html.light` sets `color-scheme: light` with pre-paint initialization script to prevent theme flashes.
- **ARIA Labels:** Interactive icon-only controls (`aria-label`, `aria-expanded`, `aria-current="page"`, `role="dialog"`, `aria-modal="true"`) maintained across navigation, chat, and key management.

## Pending Automated Audit
- Automated axe-core / Lighthouse Accessibility runs against a live browser instance have not yet been executed in this pass and should be run prior to production deployment.
