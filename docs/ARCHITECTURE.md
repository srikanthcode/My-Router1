# ProRouter Gateway Architecture

ProRouter is a unified OpenAI-compatible and Anthropic-compatible AI gateway built on a TypeScript monorepo:

- **Frontend (`apps/web`)**: Next.js 16.4.5 App Router hosted on Vercel (`https://www.prorouter.in`), acting as a thin streaming proxy (`/v1/*`, `/api/*`) when `API_BASE_URL` is configured, with demo fallback explicitly disabled in production (`demoEnabled=false`).
- **Backend API (`apps/api`)**: Fastify 5.12.5 server hosted on Render (`dist/server.mjs` + `dist/reconcile-payments.mjs`), authoritative for authentication, wallet/subscription accounting, routing, SSE streaming, tool-call handling, and Razorpay billing.
- **Database (`packages/database`)**: PostgreSQL via Drizzle ORM (`migrations/0000`–`0012`), with PGlite for local/isolated tests.
- **Shared Core (`packages/shared`)**: Canonical protocol types (`CanonicalRequest`, `CanonicalMessage`, `CanonicalStreamEvent`, `ProviderCapabilities`, `ResolvedModel`, `RoutingDecision`), pricing/money integer-paise arithmetic, HKDF encryption, and env validation.
- **Provider Adapters (`packages/providers`)**: `OpenAICompatibleAdapter`, `AnthropicAdapter`, `FreeModelsAdapter`, SSE parser with idle timeouts and abort propagation, and opaque tool-argument handling (`cleanToolArgumentArtifacts`).
- **Routing Engine (`packages/routing`)**: `ModelProfileRegistry` (40 curated profiles + `PRO_ALIASES`), `BackendModelRegistry` (consolidated Powerful & Medium verified backends), `CapabilityMatcher`, `IntelligentModelRouter`, `ProviderHealthMonitor` (half-open recovery), and `ModelBehaviorEngine`.
