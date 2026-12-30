# ProRouter UI Alignment Audit

## Issues Found & Fixed
1. **Horizontal Clipping of `Actions` / `Chat` Column**
   - Previous 8-column table (`#`, `Model`, `Status`, `Developer`, `Context`, `In/Out`, `Capabilities`, `Actions`) exceeded `max-w-7xl` (`1280px`), clipping `Chat →` off-screen and forcing horizontal scrolling.
   - **Fix:** Rebuilt as a 6-column `<colgroup>` table (`table-fixed`: `Model 36%`, `Context 9%`, `Input 11%`, `Output 11%`, `Capabilities 16%`, `Actions 17%`). Removed redundant `#` and `• Live` status columns; merged developer label cleanly into the model ID line.
2. **Oversized Header & Stacked Promotional Banners**
   - Previous `/models` page stacked the global bar, `<PageHeader>`, Free Tier box, 7-Day Unlimited banner, and ₹100 Pass banner above the search bar, pushing Row 1 down to `~758px`.
   - **Fix:** Compact `Models 193` header row + removed duplicate banners inside `ModelsTable.tsx`. First model row now starts at **`426px`** on `1366×768` (**5 full rows above the fold**, **7 full rows at `1440×900`**).
3. **Price Wrapping & Badge Clutter**
   - Previous combined `In / Out` column wrapped awkwardly onto 2–3 lines (`₹1 / mo · Unlimited`, `₹255.00 / ₹1275.00`).
   - **Fix:** Split into separate `Input (₹/1M)` and `Output (₹/1M)` columns with `whitespace-nowrap tabular-nums` and capped inline badges to **1 pill per row**.
4. **Sticky `<thead>` Overlap (Caught by Visual QA)**
   - First Playwright screenshot revealed `sticky top-14` on `<thead>` overlapping the top half of Row 1 inside the `overflow-hidden` card.
   - **Fix:** Removed `sticky top-14 z-10` from `<thead>`, rebuilt, and re-verified cleanly in both Dark and Light screenshots.
5. **ProRouter Muse Ember Branding**
   - `developer-brand.ts` previously matched `muse` to `Meta / MT`; fixed so `muse-ember` displays `ProRouter / PR`.
