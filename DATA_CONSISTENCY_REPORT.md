# Data Consistency Report

## Verified & Fixed
1. **Production API Endpoint Leak**
   - `apps/web/app/models/[...slug]/page.tsx` previously read `PUBLIC_API_BASE_URL` directly and could render `http://localhost:4100/v1/chat/completions`.
   - Fixed via `getProductionApiBaseUrl()` in `apps/web/lib/seo.ts`, ensuring public examples always default to `https://www.prorouter.in`.
2. **Third-Party Provider Branding**
   - Removed `inferdex/` prefixes and `"via Inferdex"` descriptions from frontend catalogs and model tables while keeping internal backend routing (`provider: "inferdex"`, `providerModelId: "inferdex/..."`).
3. **Unavailable Model Removed from Active Promo**
   - Live check against `https://www.prorouter.in/v1` showed `muse-ember-1.1` returned `HTTP 503 provider_unavailable`, while `deepseek-v4.1-flash-1214-batch-free`, `deepseek-v4.1-flash-1214-flex-free`, and `muse-ember-1.1-free` returned `HTTP 200` (with tool calling verified on both DeepSeek models). Removed `muse-ember-1.1` from the 7-day unlimited promo (`3f75de5`).
4. **Signed-Out Playground Auth State**
   - Stopped `/chat` from displaying `"Key Connected"` when only the guest default key existed (`e2be9cf`).

## Observed Discrepancies Requiring Canonical Backend Decision
- **Model counts across surfaces:** Homepage metadata (`188+ models`), `/models` directory, `/providers`, and `/v1/models` (`1000` entries returned live) reflect different scopes (curated public catalog vs. full registry vs. provider deployments/aliases). These should be labeled distinctly (e.g., *public models* vs. *provider routes* vs. *pass-eligible models*) from a single backend summary endpoint.
- **DeepSeek V4.1 Flash context window:** `model-profiles` / `models` pages vs. `seed.ts` should be aligned from one canonical DB record once the production Render PostgreSQL seed runs.
- **₹100 5-Day Pass eligible count & Text Combo 4 copy:** Hardcoded marketing strings across `apps/web/app/page.tsx`, `apps/web/app/pricing/page.tsx`, and `apps/web/app/ai-api-india/page.tsx` should be driven from `/plans` API config so UI never drifts from backend entitlements.
- **Production Render env:** Local `.env` was cleaned of 48 dead providers and 8 stray lines; ensure Render production has `AUTH_SECRET`, distinct `ENCRYPTION_KEY`, internal `DATABASE_URL`, `MONGODB_URI`, and active provider keys (`PROVIDER_INFERBASE_*`, `PROVIDER_INFERDEX_*`, `PROVIDER_FREEAICOM_*`, `PROVIDER_SANDBASE_*`, `PROVIDER_SYBIL_*`, `PROVIDER_FREEAI_*`, `PROVIDER_100MILIONSEEK_*`).
