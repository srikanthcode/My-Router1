# ProRouter — India SEO & Developer Adoption Strategy

**Target Market:** India (Primary), Global (Secondary)
**Domain:** `https://www.prorouter.in/`
**Currency & Payments:** INR (`₹`), UPI, Cards, Netbanking via Razorpay

---

## 1. Strategic Positioning in India

Many global LLM API aggregators price exclusively in USD and require international Visa/Mastercard credit cards or foreign billing addresses, creating friction for Indian developers, students, solo founders, and startups.

ProRouter solves this directly through:
1. **Native INR Billing & UPI Support (Razorpay):** Wallet top-ups starting at `₹1`, zero USD FX markup, instant UPI settlement.
2. **₹1 Monthly Launch Offer:** Unlimited monthly access (subject to fair-use concurrency/rate policy) to `deepseek-v4.1-flash-1214-free` (`1M` context window) for `₹1` during launch.
3. **Free Daily Quota:** `1,000,000` free tokens/day across eligible free models (`deepseek-v4.1-flash`, `qwen3.8-27b`, `deepseek-v4.1-flash-1214-free`) without requiring an international credit card.
4. **Affordable Fixed Plans:** `₹100/mo` (AI Text Combo 4) and `₹300/mo` (AI Text Combo 10) alongside Pay-As-You-Go wallets.

---

## 2. Dedicated India Landing Page (`/ai-api-india`)

- **File:** `apps/web/app/ai-api-india/page.tsx`
- **Primary Keywords:**
  - `AI API India`
  - `AI API with UPI payment`
  - `AI API pricing in INR`
  - `OpenRouter alternative India`
  - `DeepSeek V4.1 Flash India`
  - `AI API without international credit card`
- **On-Page Elements:**
  - Server-rendered explanation of INR wallet, Razorpay UPI checkout, and ₹1 Launch Pass.
  - Direct links to `/models`, `/pricing`, `/models/deepseek-v4.1-flash-1214-free`, `/free-ai-models`, and `/compare/openrouter`.
  - Localized `FAQPage` and `BreadcrumbList` structured data (`en_IN` Open Graph locale across root layout).

---

## 3. Metadata & Schema Localization

- Root `metadata` (`apps/web/app/layout.tsx`) uses `openGraph.locale = "en_IN"` and `INR` price specifications in `SoftwareApplication.offers`.
- Homepage FAQs (`apps/web/app/page.tsx`) explicitly address INR payment, Razorpay UPI top-ups, and the `₹1` DeepSeek V4.1 Flash 1214 launch access.
- `/pricing` metadata and `llms*.txt` standardize on verified INR numbers (`₹0`, `₹1`, `₹100`, `₹300`), eliminating stale or mismatched figures.
