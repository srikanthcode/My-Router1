# Redesign Implementation Report

## Summary of Changes
Executed full frontend and product transformation on branch `feat/transformation` while preserving backend routing, Qwen4-35B-A3B orchestrator, PostgreSQL ledger, auth cookies, and Razorpay server-side verification.

## Modified Files
- `apps/web/app/globals.css` — Replaced color palette, removed `.glass` / `pulseGlow` / `radarScan` / `shimmer-bg`, standardized semantic variables for Light & Dark modes.
- `apps/web/app/layout.tsx` — Pre-paint `light | dark | system` theme script, cleaned Organization/WebSite/SoftwareApplication JSON-LD.
- `apps/web/components/Logo.tsx` — Geometric Cobalt brand mark.
- `apps/web/components/ThemeToggle.tsx` — Light / Dark / System selector with persistent storage and Light/Dark surface hover contrast.
- `apps/web/components/PublicNav.tsx` — Enterprise nav (`Models`, `Providers`, `Pricing`, `Playground`, `Docs`, `Resources` dropdown, ThemeToggle, mobile drawer).
- `apps/web/components/Footer.tsx` — 4-column enterprise footer linking public catalog, comparisons, legal, and `llms.txt`.
- `apps/web/components/PublicShell.tsx` — Semantic header & `PageHeader` supporting optional `actions`.
- `apps/web/components/DashboardShell.tsx` — Organized sidebar groups (`Overview`, `Develop`, `Billing`, `Administration`, `Account`) and Light/Dark theme consistency.
- `apps/web/components/ui.tsx` — Added `Breadcrumbs` component and replaced dark-only translucent whites with semantic `bg-panel2` / `bg-panel`.
- `apps/web/components/Charts.tsx` & `LiveNetworkStats.tsx` — Removed `animate-ping` empty/status indicators; added honest zero-usage copy.
- `apps/web/app/page.tsx` — Redesigned homepage with developer hero, cURL/TypeScript/Python code panels (`min-w-0`), compact live model table, infrastructure cards, trust bar, and FAQ JSON-LD.
- `apps/web/app/models/page.tsx` & `apps/web/components/ModelsTable.tsx` — Removed stacked marketing banners, fixed `dailyFreeCount` (2 vs 4 mismatch), added mobile cards and 4-model compare bar, removed `Sparkles`.
- `apps/web/app/models/[slug]/page.tsx` — Added `Breadcrumbs`, canonical copy control, compare button, and clean metadata.
- `apps/web/app/providers/page.tsx` — Filtered disabled routes, hid internal routing priorities from public directory, labeled unknown retention policies clearly.
- `apps/web/lib/server-api.ts` & `apps/web/app/pricing/PricingContent.tsx` — Reconciled `ai-text-combo` RPM/concurrency (`40 RPM / 6 concurrent` matching `packages/database/src/seed.ts`), dynamic plan rendering, comparison table, removed `Sparkles`.
- `apps/web/app/chat/page.tsx` — Added `<h1>Playground</h1>`, fixed `100x` paise-to-USD pricing calculation error, labeled designated daily-free models as `$0.00 (1M free/day)`.
- `apps/web/app/docs/page.tsx` — Semantic sidebar hover states.
- `apps/web/app/robots.ts`, `apps/web/app/sitemap.ts`, `tests/seo-sitemap-and-metadata.test.ts` — Updated crawl rules (disallowing `/dashboard/`, `/admin/`, `/login`, `/signup`, `/api/`, `/v1/`) and included new public routes.

## New Files
- `apps/web/app/compare/page.tsx` & `CompareClient.tsx`
- `apps/web/app/pricing-calculator/page.tsx` & `CalculatorClient.tsx`
- `apps/web/app/model-benchmarks/page.tsx`
- `apps/web/app/free-ai-models/page.tsx`
- `apps/web/app/coding-models/page.tsx`
- `apps/web/app/compare/openrouter/page.tsx`
- `apps/web/app/integrations/opencode/page.tsx`
- `apps/web/public/llms.txt` & `apps/web/public/llms-full.txt`
