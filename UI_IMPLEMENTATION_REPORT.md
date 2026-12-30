# UI Implementation Report

## Modified Files (This Pass)
- `apps/web/app/globals.css` — Replaced baseline dark/light tokens with production WCAG AA palette (`#0B0D12` dark canvas, `#F8FAFC` light canvas, `--color-hover`, base `14px` / `1.5` line-height).
- `apps/web/lib/seo.ts` — Added `getProductionApiBaseUrl()` helper that filters out `localhost` / `127.0.0.1` and defaults to `https://www.prorouter.in`.
- `apps/web/app/models/[...slug]/page.tsx` — Updated code examples to use `getProductionApiBaseUrl()`.
- `apps/web/app/layout.tsx` — Removed duplicate global `<Unlimited7DayPopup />` mount to eliminate simultaneous floating popups.
- `apps/web/components/LaunchOfferModal.tsx` — Scoped modal/dock off `/models`, `/chat`, and `/providers`.
- `apps/web/components/PublicShell.tsx` — Added single compact New Year Offer announcement bar (auto-hides after `2027-01-07T18:29:59Z`) and bumped eyebrow typography to `12px`.
- `apps/web/components/PublicNav.tsx` — Promoted `/compare` to top-level navigation and added `/free-ai-models` to Resources.
- `apps/web/components/ModelsTable.tsx` — Upgraded model names (`15px`), model IDs (`12px`), and offer/status badges (`12px`) across desktop table and mobile cards.

## Prior Related Fixes (Already Committed)
- `e2be9cf` — Fixed signed-out fake `"Key Connected"` state on `/chat`, added mobile API Key & Inspector modal, added responsive mobile card layout on `/dashboard/keys`, and excluded `/chat` from promo popup overlap.
- `3f75de5` — Removed unavailable `muse-ember-1.1` (503) and kept the 3 verified working models in the New Year 7-day unlimited offer (`Dec 31 – Jan 7, 2027`).
- `0207e33` — Removed third-party `inferdex` branding from frontend IDs/descriptions.

## Deployment Status
Per instructions, **no production push or deployment was performed** for this redesign pass. Run `git status` / `git diff` and review locally before deploying.
