# Test & Verification Results

- **Mocked / PGlite Integration & Protocol Suite (`npm test`)**:
  - Updated after latest protocol hardening edits in `packages/providers/src/openai.ts`, `apps/api/src/routes/chat.ts`, `apps/api/src/routes/messages.ts`, and `tests/gateway-protocol-hardening.test.ts`.
  - Covers OpenAI Chat, Anthropic Messages (`/v1/messages`, `/v1/messages/count_tokens`), Responses API, chunk-boundary tool argument reconstruction, late tool ID stability, interrupted stream detection, wallet atomicity, Razorpay webhook-free recovery, RBAC, and SEO sitemap/metadata.
- **Real Upstream Provider Probes (`scripts/probe-working-providers.mjs`)**:
  - `ovh-kepler`: 17/21 chat/vision models returned `HTTP 200` (`320–3698ms`).
  - `blockrun` (`billing_mode: free`): 6/9 free models returned `HTTP 200` in full probe (`8/9` across runs).
  - `aihorde`: `debug-Gemma-4-E2B-it-ARA-Abliterated.i1` returned `HTTP 200` (`stream+tools+json`).
- **SEO Audit (`npm run seo:audit` against local compiled Next.js 16.4.5 server)**:
  - 46 audited URLs: `45` HTTP 200, `1` intentional 404, `0` HTTP 5xx, `0` duplicate titles, `0` canonical mismatches, `0` broken links.
