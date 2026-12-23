# ProRouter Pricing & Entitlement Strategy

## Authoritative Plan Structure (`packages/database/src/seed.ts` & `apps/api/src/routes/plans.ts`)

| Plan Slug | Price | Billing Mode | Rate Limit | Concurrency | Scope / Entitlement |
| --- | --- | --- | --- | --- | --- |
| `free` (Free Developer) | ₹0 | Daily free quota | 10 RPM | 2 concurrent | `1,000,000` shared tokens/day across 2 designated models (`deepseek-v4.1-flash`, `qwen3.8-27b`), daily `Asia/Kolkata` reset |
| `text-combo-4` | ₹100 / month | Metered bundle / Fair-use | 20 RPM | 3 concurrent | 4 selected text-to-text models with transparent fair-use policy |
| `text-combo-10` | ₹300 / month | Metered bundle / Fair-use | 40 RPM | 6 concurrent | 10 selected text-to-text models with coding, reasoning, and tool-calling coverage |
| `text-combo-4-annual` | ₹999 / year | Annual bundle | 20 RPM | 3 concurrent | Same 4-model bundle billed annually |
| `text-combo-10-annual` | ₹2,999 / year | Annual bundle | 40 RPM | 6 concurrent | Same 10-model bundle billed annually |
| `ai-text-combo` (Legacy) | ₹199 / month | Metered allowance (`₹100` pool) | **40 RPM** | **6 concurrent** | Grandfathered 4-model combo (`deepseek-v4.1-flash`, `qwen3.8-27b`, `gpt-oss-20b`, `ling-3.1-flash`) |
| Pay-As-You-Go Wallet | ₹1+ custom recharge | Prepaid metered balance | Plan/route default | Plan/route default | Full catalog billed per million tokens; unused credits do not expire |

## Verified Pricing Consistency Fixes Applied
1. **AI Text Combo RPM & Concurrency Mismatch**: Reconciled `apps/web/lib/server-api.ts` and `apps/web/app/pricing/PricingContent.tsx` from hardcoded `60 RPM / 8 concurrent` to match authoritative `seed.ts` (`40 RPM / 6 concurrent` for `ai-text-combo`, and dynamically reading `plan.freeRpm` / `plan.concurrency`).
2. **Free Tier Model Count Mismatch**: Reconciled `apps/web/components/ModelsTable.tsx` (`dailyFreeCount`) from counting `m.isFree || ...` (`4+`) to strictly count the backend-configured designated free models (`2`: `deepseek-v4.1-flash` and `qwen3.8-27b`) via `freeEligibleSlugs`.
3. **Playground USD Display Bug**: Fixed `100x` paise-to-USD conversion error (`DEFAULT_USD_TO_INR_RATE` -> `DEFAULT_USD_TO_INR_RATE * 100`) in `apps/web/app/chat/page.tsx` and surfaced `$0.00 (1M free/day)` on designated free models.

## Safeguards Against Unfunded Unlimited Promises
- All monthly subscriptions enforce explicit RPM, concurrency, and `fairUsePolicy` limits on the backend (`packages/database/src/seed.ts`).
- No lifetime unlimited inference plan is enabled without positive unit-economics sign-off.
- Overage deduction from prepaid wallet balances remains strictly opt-in (`overageEnabled` flag).
