# Functional Regression Report

## Build & Type Checking
- **Workspace Backend & Packages (`npm run typecheck`)**: Passed (`tsc -p packages/shared && tsc -p packages/database && tsc -p packages/providers && tsc -p packages/routing && tsc -p apps/api`).
- **Frontend TypeScript (`apps/web`, `tsc --noEmit`)**: Passed with 0 errors.
- **Next.js Production Build (`apps/web`, `next build`)**: Succeeded in `21.5s` compilation + `21.2s` TypeScript + `2.5s` static generation (`22/22` pages).

## Automated Unit & Integration Tests (`vitest`)
Executed `vitest run tests/no-hardcoded-secrets.test.ts tests/seo-sitemap-and-metadata.test.ts tests/qwen-orchestrator.test.ts`:
- `tests/qwen-orchestrator.test.ts`: **7 passed (7)** — direct mode, orchestrated mode, concurrency queue, HTTP 429/500/invalid JSON/timeout/fallback.
- `tests/no-hardcoded-secrets.test.ts`: **1 passed (1)** — verified zero hardcoded provider credentials or `Bearer` / `sk-` literals across `apps/api/src`, `apps/web/app`, `apps/web/lib`, and `packages`.
- `tests/seo-sitemap-and-metadata.test.ts`: **5 passed (5)** — verified `robots.txt` allow/disallow rules, dynamic `sitemap.xml`, `buildPageMetadata` canonicals, `NOINDEX_ROBOTS`, and `getDefaultModelDetail` 404 handling.
- **Total**: **3 test files passed, 13 tests passed**.

## Endpoint Checks (`http://localhost:3005`)
- `GET /llms.txt`: HTTP `200`
- `GET /llms-full.txt`: HTTP `200`
- `GET /robots.txt`: HTTP `200`
- `GET /sitemap.xml`: HTTP `200`

## Note on Live Backend Dependencies
During local Playwright rendering of `/pricing`, `/api/plans/recharge-quote` returned `503 Service Unavailable` because the standalone API server (`localhost:4000`) was intentionally stopped; UI error handling accurately displayed `"Backend service is temporarily unavailable. Please retry in a moment."` rather than mocking or faking a server quote.
