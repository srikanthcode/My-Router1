# Model Routing & Alias Consolidation

- **Frontend Profiles (`ModelProfileRegistry`)**: 40 curated profiles (`packages/routing/src/catalog-generator.ts`) plus `MODEL_ALIASES` / `PRO_ALIASES` and DB overrides (`model_aliases` table).
- **Backend Registry (`BackendModelRegistry`)**: Categorized into `powerful` (8 verified entries across `ovh-kepler` & `blockrun`), `medium`, and `fast` tiers.
- **Hard Capability Filtering (`CapabilityMatcher.match`)**:
  - Image requests (`hasImages: true`) or `category === "vision"` require `vision: "supported"` (`ovh-kepler/Qwen2.5-VL-72B-Instruct`).
  - Tool requests (`requiresTools: true`) require `supportsNativeTools !== false` and `tool_calling !== "unsupported"`.
  - Text-only coding profiles (e.g. `gpt-4.1`) route to `ovh-kepler/Qwen3.5-397B-A17B` -> `ovh-kepler/gpt-oss-120b` -> `aihorde/koboldcpp/debug-Gemma-4-E2B-it-ARA-Abliterated.i1`.
- **Circuit Breaker (`ProviderHealthMonitor`)**: Half-open probe recovery after `cooldownUntil` expires; `recordSuccess` resets `failureCount = 0`.
