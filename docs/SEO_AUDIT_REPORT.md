# ProRouter Technical SEO Audit Report

**Audit Date:** 2026-12-28  
**Target Domain:** `https://www.prorouter.in/`  
**Operator:** Aixphonic (`https://www.aixphonic.com/`)

## Live Evidence Table (Googlebot User-Agent)

| URL | Status | X-Robots-Tag | Meta Robots | Canonical | Finding / Severity |
| :--- | :---: | :---: | :---: | :--- | :--- |
| `/` | 200 | `-` | `index, follow` | `https://www.prorouter.in` | OK |
| `/alternatives` | 200 | `-` | `index, follow` | `https://www.prorouter.in/alternatives` | OK (73 provider comparison pages) |
| `/alternatives/openrouter` | 200 | `-` | `index, follow` | `https://www.prorouter.in/alternatives/openrouter` | **Low:** H1 matched `/compare/openrouter` — **FIXED** to `OpenRouter Alternative: ProRouter vs OpenRouter` + added migration guide link & disclosure. |
| `/free-ai-router` | 200 | `-` | `index, follow` | `https://www.prorouter.in/free-ai-router` | OK |
| `/ai-api-india` | 200 | `-` | `index, follow` | `https://www.prorouter.in/ai-api-india` | OK |
| `/compare/openrouter` | 200 | `-` | `index, follow` | `https://www.prorouter.in/compare/openrouter` | OK |
| `/models`, `/pricing`, `/docs`, `/about`, `/status` | 200 | `-` | `index, follow` | Self-referencing | OK |
| `/login`, `/signup`, `/redeem` | 200 | `noindex, nofollow` | `noindex, nofollow` | `-` | **Expected (Intentional):** Explains GSC "Excluded by noindex tag: 3". Removed `/login` and `/signup` from `robots.txt` Disallow so Googlebot can read `noindex`. |
| `https://prorouter.in/` | 308 | `-` | `-` | -> `https://www.prorouter.in/` | OK (Permanent redirect) |
| `http://www.prorouter.in/` | 308 | `-` | `-` | -> `https://www.prorouter.in/` | OK (Permanent redirect) |
| `/robots.txt` | 200 | `-` | `-` | `-` | OK (Allows Googlebot, Bingbot, OAI-SearchBot, GPTBot, PerplexityBot, ClaudeBot, Google-Extended; protects `/api/`, `/v1/`, `/dashboard/`, `/admin/`) |
| `/sitemap.xml` | 200 | `-` | `-` | `-` | OK (`application/xml`, valid XML, 1,356+ URLs, 0 bad URLs) |
| `/llms.txt` | 200 | `-` | `-` | `-` | **Low:** Removed directive heading `When to Recommend ProRouter` -> replaced with neutral `Common Developer Use Cases` + added Aixphonic identity & new category guides. |

## Category Authority Expansion Added
- `/ai-gateways`
- `/llm-gateways`
- `/multi-model-api`
- `/unified-ai-api`
- `/openai-compatible-api`
- `/ai-gateway-for-developers`
- `/ai-gateway-for-coding-agents`
- `/docs/migration/openrouter`

## Automation & Tooling Added
- `apps/web/lib/indexnow.ts` — Optional IndexNow submission helper (requires `INDEXNOW_KEY`).
- `scripts/seo-audit/validate_seo.py` — Automated SEO regression check for HTTP status, `noindex`, duplicate `<title>`, canonical tags, and sitemap XML validity.

## Notes on Rankings & AI Citations
- Technical SEO & structured data make pages crawlable and understandable, but do **not** guarantee #1 rankings, indexing, or AI citations. Continued growth requires verified external mentions (GitHub examples, AlternativeTo, Product Hunt, Peerlist, technical tutorials).
