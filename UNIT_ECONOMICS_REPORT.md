# ProRouter Unit Economics & Sustainability Analysis

## Key Cost Drivers
- **Upstream Token Costs**: Input, output, cached-input, and reasoning tokens across upstream providers (billed per 1M tokens and converted at `usdToInrRate = 88.50` / backend config).
- **Payment Processing & Taxes**: Razorpay gateway fee (~2% domestic UPI/cards; higher on international cards) + applicable GST handling, computed server-side via `/api/plans/recharge-quote`.
- **Infrastructure Overhead**: API gateway compute, PostgreSQL ledger, Redis/rate-limit state, and frontend hosting.

## Plan Sustainability Evaluation
1. **Free Developer (`₹0`, 1M tokens/day across 2 models)**:
   - Viable as an acquisition funnel only when backed by low-cost / free-quota upstream routes and strict per-user account anti-abuse rules (`AuthForm.tsx` Gmail canonicalization blocking disposable/alias farming + backend RPM `10` / concurrency `2` limits).
   - Contingency: Backend `DAILY_FREE_ELIGIBLE_MODELS` allows immediate adjustment of eligible free models without frontend code changes.
2. **Pay-As-You-Go Prepaid Wallet (`₹1` minimum recharge)**:
   - Positive gross margin per request because `pricing.inputPerMillion` and `pricing.outputPerMillion` include transparent retail margin above upstream wholesale rates (`DEFAULT_USD_TO_INR_RATE` localized ledger).
   - Small ₹1 recharges carry minimal fixed transaction drag under Razorpay UPI; server-side quote transparency ensures net wallet credit never diverges from verified Razorpay payment capture.
3. **Monthly Bundles (`₹100` Text Combo 4 / `₹300` Text Combo 10 / `₹199` Legacy Metered Allowance)**:
   - **Metered Allowance Model (`ai-text-combo` ₹199 -> ₹100 allowance pool)**: Hard-capped gross cost exposure (`₹100` inference pool vs `₹199` revenue = `~₹99` gross headroom before gateway fees, ~47–49% gross margin even under 100% allowance utilization).
   - **Fixed-Price Bundles (`text-combo-4` ₹100 / `text-combo-10` ₹300)**: Requires strict backend `eligibleModels` enforcement restricting included models to high-efficiency, low-cost inference models plus `20–40 RPM` and `3–6` concurrency fair-use caps. Heavy users exhausting upstream unit margin must be governed by backend fair-use thresholds so gross margin stays positive across conservative, base, and heavy usage scenarios.
4. **Lifetime Membership Recommendation**:
   - **Do NOT launch lifetime unlimited inference**. If offered in the future, restrict strictly to platform fee discounts or a fixed non-replenishing credit grant funded upfront.
