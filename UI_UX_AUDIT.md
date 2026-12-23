# ProRouter UI/UX Audit Report

## Scope
Baseline inspection across public routes (`/`, `/models`, `/models/[slug]`, `/providers`, `/pricing`, `/chat`, `/docs`, `/login`, `/status`) and authenticated dashboard shell (`apps/web`), benchmarked against developer infrastructure standards (Stripe, Vercel, Linear, Cloudflare, OpenRouter).

## Baseline Findings & Remediation Status

| Route | Issue | Severity | Resolution | Status |
| --- | --- | --- | --- | --- |
| Global / Theme | Legacy dark-only surface colors (`#020617`), neon green accent (`#22c55e`), translucent white overlays (`bg-white/[0.04]`) invisible in Light mode, `.glass`, and `pulseGlow`/`radarScan` animations | High | Replaced with semantic Light/Dark CSS tokens in `apps/web/app/globals.css`, `ThemeToggle.tsx`, `ui.tsx`, `PublicNav.tsx`, `DashboardShell.tsx`, `Charts.tsx` | Resolved |
| `/` | Unverified `"zero-downtime"` / `#1` SEO claims, animated ping dot in `LiveNetworkStats.tsx`, and mobile grid overflow from `<pre>` without `min-w-0` | High | Rebuilt `apps/web/app/page.tsx` with restrained developer hero, live model table, TypeScript/Python SDK panels with `min-w-0`, verifiable trust links, and removed `animate-ping` | Resolved |
| `/models` | 3 stacked promo banners pushed catalog table below fold; free counter showed 4+ models while `promo_free` filtered to 2; `<Sparkles />` badges; unverified `"Zero latency overhead"` copy; no mobile card layout | High | Removed stacked banners, kept compact single backend-synced entitlement strip, passed `freeEligibleSlugs`, added mobile cards + 4-model comparison bar | Resolved |
| `/models/[slug]` | Missing breadcrumbs, `"zero downtime"` claim in metadata, and generic hover state in Light mode | Medium | Added `Breadcrumbs`, Copy Canonical ID, Compare link, and semantic hover states | Resolved |
| `/providers` | Internal routing priority numbers displayed prominently; unknown retention policies lacked explicit disclosure; disabled routes could appear | Medium | Filtered active providers, separated customer view from internal priority, labeled unknown retention explicitly | Resolved |
| `/pricing` | Displayed `60 RPM / 8 concurrent` for `ai-text-combo` while authoritative `packages/database/src/seed.ts` sets `40 RPM / 6 concurrent` | Critical | Synchronized `server-api.ts` and `PricingContent.tsx` to derive RPM/concurrency from plan data (`40 RPM / 6 concurrent` for `ai-text-combo`) and added comparison table | Resolved |
| `/chat` | Missing `<h1>` landmark; `DEFAULT_USD_TO_INR_RATE` paise conversion bug displayed `$18.48 / $35.93` (`100x` inflated) on free models; pulsing idle indicator | Critical | Added `<h1>Playground</h1>`, fixed paise-to-USD division (`* 100`), displayed `$0.00 (1M free/day)` for free models, removed `Sparkles` & idle pulse | Resolved |
| `/docs` | `hover:bg-white/[0.04]` sidebar highlight invisible in Light mode | Low | Switched to semantic `hover:bg-panel2` | Resolved |
| `/dashboard` | Empty usage state used `animate-ping` dot | Low | Replaced in `Charts.tsx` with factual `"Zero Usage Recorded Yet"` message | Resolved |
