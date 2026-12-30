# ProRouter UI/UX Audit

## Scope
Audited the production Next.js App Router frontend (`apps/web`) for visual hierarchy, theme readability, promotional clutter, API example accuracy, navigation discoverability, mobile usability, and data consistency.

## Key Findings

### Critical Issues
1. **Production API URL leak (`localhost:4100`)**
   - `apps/web/app/models/[...slug]/page.tsx` read `process.env.PUBLIC_API_BASE_URL` directly without rejecting `localhost` / `127.0.0.1`, causing development endpoints to leak into public cURL examples when `PUBLIC_API_BASE_URL=http://localhost:4100` was present in environment files.
   - **Status:** Fixed via `getProductionApiBaseUrl()` in `apps/web/lib/seo.ts` (defaults to `https://www.prorouter.in`).
2. **Simultaneous floating promotional popups**
   - `LaunchOfferModal` and `Unlimited7DayPopup` were both mounted globally in `apps/web/app/layout.tsx`, allowing overlapping overlays to obscure model rows, pricing controls, and chat input.
   - **Status:** Fixed — removed global `Unlimited7DayPopup` mount, scoped `LaunchOfferModal` off `/models`, `/chat`, and `/providers`, and introduced a single compact announcement bar in `PublicShell`.
3. **Signed-out `"Key Connected"` false state**
   - `/chat` previously auto-saved `pro_sk_live_playground_default` to `localStorage` and displayed `"Key Connected"` / `"Connected & Saved"` before sign-in.
   - **Status:** Fixed in earlier commit `e2be9cf` (`hasOwnApiKey` + `isAuthenticated` gating).

### Typography & Contrast Issues
- `ModelsTable.tsx` contained 48 occurrences of undersized text classes (`9px`–`11.5px`) for model names (`13px`), IDs (`10.5px`), and badges (`9.5px`–`10px`).
- **Status:** Upgraded model names to `15px`, model IDs to `12px`, badges to `12px`, and page eyebrows to `12px`.
- Updated `globals.css` dark and light semantic palettes to match WCAG 2.2 AA contrast targets (`#0B0D12` / `#12161E` / `#F4F7FB` / `#C0CAD9` / `#9AA9BE` dark; `#F8FAFC` / `#FFFFFF` / `#0F172A` / `#475569` / `#64748B` light).

### Navigation & Mobile Issues
- **Compare** was buried inside the **Resources** dropdown rather than promoted to top-level navigation.
  - **Status:** Promoted `/compare` to `primaryLinks` in `PublicNav.tsx` and added `/free-ai-models` to `Resources`.
- Mobile `/chat` API key entry and `/dashboard/keys` table layout were previously inaccessible or cramped.
  - **Status:** Fixed in `e2be9cf` (mobile API Key & Inspector sheet on `/chat`, responsive card list on `/dashboard/keys`).

### Remaining Backend-Dependent Items
- Unifying model count definitions across homepage titles, `/models`, `/providers`, and `/v1/models` requires confirming whether counts reflect unique canonical models, aliases, or provider deployments (see `DATA_CONSISTENCY_REPORT.md`).
- Live Playwright visual diffs and Lighthouse audits should be run against the rebuilt local or staging server before production deployment.
