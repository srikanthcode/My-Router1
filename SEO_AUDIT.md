# ProRouter Technical SEO, AEO & GEO Audit

## Crawlability & Indexing (`apps/web/app/robots.ts`, `apps/web/app/sitemap.ts`)
- **`robots.ts`**:
  - Allows public catalog, comparison, docs, pricing, and integration routes for search crawlers (`Googlebot`, `Bingbot`, `Applebot`, `DuckDuckBot`, `Baiduspider`, `YandexBot`) and AI retrieval/search agents (`OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Claude-SearchBot`, `ClaudeBot`, `/llms.txt`, `/llms-full.txt`).
  - Disallows private/operational routes (`/api/`, `/v1/`, `/dashboard/`, `/admin/`, `/login`, `/signup`) across wildcards and search bots.
  - Disallows bulk scraping crawlers (`CCBot`, `Bytespider`).
  - Preserves preview-deployment `disallow: /` safeguard when `isPreviewDeployment()` is true.
- **`sitemap.ts`**:
  - Excludes authenticated/private routes and disabled models.
  - Publishes canonical HTTPS URLs for core public pages (`/`, `/models`, `/compare`, `/pricing`, `/pricing-calculator`, `/free-ai-models`, `/coding-models`, `/compare/openrouter`, `/integrations/opencode`, `/model-benchmarks`, `/chat`, `/providers`, `/rankings`, `/docs`, `/status`, `/changelog`, legal pages) plus dynamic `/models/[slug]` entries.

## Structured Data & Metadata (`apps/web/app/layout.tsx`, `page.tsx`, `models/[slug]/page.tsx`, `free-ai-models/page.tsx`)
- Removed unverified `#1` and `zero-downtime` claims from global metadata and `SoftwareApplication` / `Organization` JSON-LD.
- Added `FAQPage` structured data on `/` and `/free-ai-models`, plus `BreadcrumbList` + `SoftwareApplication` on `/models/[slug]` and visual `Breadcrumbs` navigation.
- Confirmed `NOINDEX_ROBOTS` remains enforced on `/login`, `/signup`, `/dashboard/*`, and 404 model routes.

## AI Engine Optimization (`llms.txt` & `llms-full.txt`)
- Added `apps/web/public/llms.txt` and `apps/web/public/llms-full.txt` documenting verified OpenAI/Anthropic endpoints, the 1M/day free tier across 2 models, ₹1+ UPI wallet recharge, coding-agent configs (`opencode.json`, Claude Code), and explicit compatibility/retention disclosures.
- Verified HTTP `200` on `/llms.txt`, `/llms-full.txt`, `/robots.txt`, and `/sitemap.xml`.
