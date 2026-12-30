# Visual QA Report

## Screenshots Inspected
All screenshots were captured directly from the rebuilt production app (`http://127.0.0.1:3111/models`) and visually reviewed:
- `models_1366_dark.png` — Matte dark mode (`#0D0F12` canvas, `#13161A` surface, `#191D23` table header).
- `models_1366_light.png` — Clean light mode (`#F8F9FB` canvas, `#FFFFFF` surface, `#F3F5F8` table header).
- `models_390_dark.png` — Mobile stacked card layout (`390×844`), zero horizontal overflow.

## Iteration Catch & Fix
- **Pass 1:** Visually detected `sticky top-14 z-10` on `<thead>` overlapping the top half of Row 1 (`DeepSeek V4.1 Flash 1214 Batch (Free)`) inside the rounded `overflow-hidden` table container.
- **Pass 2:** Removed `sticky top-14 z-10`, rebuilt (`110/110` pages), re-ran Playwright, and re-inspected both `models_1366_dark.png` and `models_1366_light.png`. **Row 1 now renders completely clear below `<thead>`** with 5 full rows visible at `1366×768`.

## Visual Quality Highlights
- Flat, opaque matte surfaces — no glassmorphism, glow, or nested decorative panels.
- Crisp typography: `15px` model names, `12px` copyable model IDs with developer inline, `13.5px` tabular-nums prices split into separate `Input (₹/1M)` and `Output (₹/1M)` columns.
- Uniform `Chat →` buttons (`min-w-[76px] h-[34px]`) aligned on the right edge with zero clipping.
- Clean `Capabilities` display (`Reasoning, Tools +1`) with full list in tooltip.
