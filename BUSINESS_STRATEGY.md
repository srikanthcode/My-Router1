# ProRouter Business Transformation & Market Strategy

## Executive Positioning
- **Brand Identity**: ProRouter (`https://www.prorouter.in/`) — Unified AI API Gateway, Model Marketplace, and Developer Infrastructure Platform.
- **Core Value Proposition**: One API. Access AI models with transparent INR (Razorpay UPI, RuPay, domestic cards, NetBanking starting at ₹1) and USD billing, predictable monthly subscription bundles, and coding-agent compatibility.
- **Primary Target Segments**:
  1. Individual developers, students, and builders in India and emerging markets seeking UPI-accessible pay-as-you-go inference without international FX card friction or $5+ minimums.
  2. Coding-agent users (OpenCode, Cline, Kilo Code, Claude Code, Cursor, Aider) requiring OpenAI (`/v1/chat/completions`, `/v1/responses`) and Anthropic (`/v1/messages`) endpoint support.
  3. Startups and SaaS teams preferring capped monthly bundles with explicit opt-in wallet overage rather than unexpected metered bills.

## Competitive Differentiation vs. Incumbent Gateways (OpenRouter, Groq, Together AI)
- **Local Payment Accessibility**: Supports ₹1 minimum wallet top-ups via Razorpay UPI alongside USD billing (`PricingContent.tsx`, `apps/api/src/routes/plans.ts`).
- **Predictable Cost Controls**: Monthly bundle plans allocate a dedicated metered allowance bucket (`monthlyAllowancePaise`) with wallet overage defaulting to `false` (opt-in only).
- **Zero-Cost Entry**: Account-scoped Free Developer tier (`1,000,000` shared tokens/day across `deepseek-v4.1-flash` and `qwen3.8-27b`, resetting daily in `Asia/Kolkata`).
- **Central Backend Orchestration**: Configurable Qwen4-35B-A3B hybrid/direct/orchestrated mode preserving selected user models (`direct`, `orchestrated`, `hybrid`).

## Conversion Funnel Architecture
1. **Top-of-Funnel Discovery**: Intent-focused public pages (`/free-ai-models`, `/coding-models`, `/compare`, `/compare/openrouter`, `/integrations/opencode`, `/pricing-calculator`) + machine-readable `/llms.txt` and `/llms-full.txt`.
2. **Activation**: Frictionless Playground (`/chat`) + instant free API key creation (`/signup` -> `/dashboard/keys`) with 1M daily free tokens across designated models.
3. **Monetization**: Low-friction ₹1+ Pay-As-You-Go wallet top-ups for full catalog access, plus recurring monthly bundles (`text-combo-4` ₹100/mo, `text-combo-10` ₹300/mo) and annual options where approved.
