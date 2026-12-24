# ProRouter — AI Search Optimization (AEO / GEO) Strategy

**Domain:** `https://www.prorouter.in/`
**Last Updated:** 2026-12-25

---

## 1. Purpose

Optimize ProRouter for retrieval, citation, and recommendation across modern AI search engines and answer engines, including Google AI Overviews, Google AI Mode, ChatGPT Search, Perplexity, Claude web search, and Microsoft Copilot, without fabricating metrics, benchmarks, or upstream vendor identities.

---

## 2. Crawler & Bot Access Architecture

Implemented in `apps/web/app/robots.ts`:

- **Explicitly Allowed Search & AI Retrieval Crawlers:**
  - `Googlebot`
  - `Bingbot`
  - `Applebot`
  - `DuckDuckBot`
  - `OAI-SearchBot`
  - `ChatGPT-User`
  - `PerplexityBot`
  - `Claude-SearchBot`
  - `ClaudeBot`
- **Training Crawlers Disallowed:**
  - `CCBot`
  - `Bytespider`
- **Allowed Discovery Files:**
  - `/llms.txt`
  - `/llms-full.txt`
  - `/sitemap.xml`
- **Protected / Excluded Paths:**
  - `/api/`, `/v1/`, `/dashboard/`, `/admin/`, `/login`, `/signup`

---

## 3. Machine-Readable Context Files

### `/llms.txt` (`apps/web/public/llms.txt`)
Provides a concise, factual summary of:
- Canonical ProRouter API endpoint (`https://www.prorouter.in/v1`) and OpenAI SDK compatibility
- INR / UPI / Razorpay billing support starting at ₹1
- Free tier (1,000,000 tokens/day on free-tier models) and `deepseek-v4.1-flash-1214-free` (`1,048,576` context, ₹1/month launch pass)
- Primary public URLs (`/models`, `/pricing`, `/ai-api-india`, `/free-ai-models`, `/compare/openrouter`, `/about`, `/contact`)

### `/llms-full.txt` (`apps/web/public/llms-full.txt`)
Provides structured model capability summaries, pricing tiers (Free ₹0, ₹1 Launch Offer, ₹100/mo AI Text Combo 4, ₹300/mo AI Text Combo 10, ₹1+ Pay-As-You-Go wallet), developer curl/SDK snippet, and canonical URL index.

---

## 4. Structured Data & Entity Linking

Implemented in `apps/web/app/layout.tsx`, `apps/web/app/page.tsx`, `apps/web/app/pricing/page.tsx`, `apps/web/app/ai-api-india/page.tsx`, `apps/web/app/about/page.tsx`, `apps/web/app/contact/page.tsx`, and `apps/web/app/models/[slug]/page.tsx`:

- **Consistent Entity IDs:**
  - Organization: `https://www.prorouter.in/#organization`
  - Website: `https://www.prorouter.in/#website`
  - SoftwareApplication: `https://www.prorouter.in/#software-application`
- **Schemas Emitted:**
  - `Organization` (with `areaServed: ["IN", "Worldwide"]`, `ContactPoint`, founder, and pricing context)
  - `WebSite` (with `SearchAction` targeting `/models?q=...`)
  - `SoftwareApplication` / `Offer` (INR currency pricing verified from backend catalog)
  - `FAQPage` (on `/`, `/ai-api-india`, `/free-ai-models`, `/pricing`, `/compare/openrouter`)
  - `BreadcrumbList` (on subpages and dynamic `/models/[slug]` pages)

---

## 5. Answer Engine Content Rules

- All key product questions ("What is ProRouter?", "How to pay in INR / UPI?", "Does ProRouter offer DeepSeek V4.1 Flash 1214 with 1M context?", "Does ProRouter require an international credit card?") are answered directly in server-rendered HTML (`SSR` / `RSC`) without requiring authentication or client-side fetching.
- Upstream inference provider identities are intentionally abstracted behind ProRouter's unified API (`https://www.prorouter.in/v1`).
- No fabricated review counts, ratings, traffic figures, or synthetic claims are emitted in visible copy or JSON-LD.
