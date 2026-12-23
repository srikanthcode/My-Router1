# Performance & Optimization Report

## Build Output Summary (`apps/web`, Next.js 16.4.5 Turbopack)
- Static prerendered routes (`22/22`): `/_not-found`, `/admin`, `/changelog`, `/compare/openrouter`, `/dashboard`, `/dashboard/activity`, `/dashboard/admin`, `/dashboard/astra`, `/dashboard/inspector`, `/dashboard/keys`, `/dashboard/referrals`, `/dashboard/settings`, `/dashboard/subscriptions`, `/dashboard/text/*`, `/dashboard/transactions`, `/dashboard/usage`, `/dashboard/wallet`, `/docs`, `/icon.svg`, `/integrations/opencode`, `/login`, `/privacy`, `/refund`, `/robots.txt`, `/security`, `/signup`, `/terms`.
- Server-rendered dynamic catalog/SEO routes: `/`, `/models`, `/models/[slug]`, `/compare`, `/providers`, `/pricing`, `/pricing-calculator`, `/free-ai-models`, `/coding-models`, `/model-benchmarks`, `/chat`, `/rankings`, `/status`, `/sitemap.xml`.

## Frontend Engineering Improvements
- Eliminated CSS glassmorphism (`backdrop-filter: blur` on heavy layers), animated radial backgrounds, and `animate-ping` / `animate-pulse` decorative loops that increased compositor work.
- Restricted `/models` initial payload rendering to paginated chunks (`25/50/100` rows per page) with mobile card layout below `md` breakpoint.
- Added pre-paint synchronous `<script>` in `apps/web/app/layout.tsx` reading `localStorage("prorouter-theme")` and `prefers-color-scheme` to prevent FOUC and hydration mismatches.

## Remaining Limitations & Measurement Notes
- Full Core Web Vitals (`LCP`, `INP`, `CLS`) under production CDN traffic should be measured against the deployed `https://www.prorouter.in` environment with live API latency included (`apps/api` was offline during local static/SSR UI audit).
