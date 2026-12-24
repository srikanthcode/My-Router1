# ProRouter — Evidence-Based Competitor Comparison Reference

**Last Verified:** 2026-12-25
**Note:** Comparison points reflect publicly observable platform mechanics as implemented in ProRouter (`apps/web/app/compare/openrouter/page.tsx` and verified backend plan configuration). No competitor performance metrics or third-party claims are fabricated.

---

## 1. ProRouter vs. OpenRouter (`/compare/openrouter`)

| Dimension | ProRouter (`prorouter.in`) | Global USD Gateways (e.g., OpenRouter) |
| :--- | :--- | :--- |
| **Billing Currency** | **INR (₹)** | USD ($) |
| **Payment Methods** | **UPI, RuPay/Domestic Cards, Netbanking (Razorpay)** | Primarily international credit/debit cards / USD rails |
| **Minimum Top-Up** | **₹1** | Typically $5+ USD minimum credit purchase |
| **API Standard** | OpenAI-compatible (`/v1/chat/completions`, `/v1/models`) | OpenAI-compatible |
| **Free Daily Quota** | **1,000,000 tokens/day** on free models | Variable free-model request caps |
| **Launch Access** | **₹1/month** for `deepseek-v4.1-flash-1214-free` (`1M` context) | Not offered |
| **Subscription Combos** | `₹100/mo` (Text Combo 4), `₹300/mo` (Text Combo 10) | Pay-as-you-go credit model |

---

## 2. SEO & Differentiation Strategy

- **Target Commercial Intent:**
  - `OpenRouter alternative India`
  - `Cheapest OpenRouter alternative`
  - `Pay AI API in INR with UPI`
  - `AI API without international credit card`
- **Content Integrity Rules:**
  - Frame differences around verifiable billing UX (INR/UPI vs USD/international card), OpenAI SDK drop-in compatibility (`base_url="https://www.prorouter.in/v1"`), transparent model pricing, and `₹1` launch access.
  - Keep internal upstream inference provider details private inside the backend routing layer.
