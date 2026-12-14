# Provider Matrix (Observed Probe Results)

| Provider | Base URL | Auth Mode | Status | Observed Result |
| :--- | :--- | :--- | :--- | :--- |
| `ovh-kepler` | `https://oai.endpoints.kepler.ai.cloud.ovh.net/v1` | `none` | **VERIFIED** | 17 / 21 chat/vision models `200 OK` (`320–3698ms`) |
| `blockrun` | `https://blockrun.ai/api/v1` | `none` (`billing_mode: free`) | **VERIFIED** | 6 / 9 free models `200 OK` in full probe (`8 / 9` across runs) |
| `aihorde` | `https://oai.aihorde.net/v1` | `bearer` (`0000000000`) | **DEGRADED** (Queue fallback) | `debug-Gemma-4-E2B-it-ARA-Abliterated.i1` `200 OK` (`stream+tools+json`); queue-dependent |
| `prorouter-gateway` | `https://api.tokenjuice.ai/v1` (legacy) | `bearer` | **INVALID_ENDPOINT** (Disabled) | DNS `NXDOMAIN` |
| `groq` | `https://api.groq.com/openai/v1` | `bearer` | **AUTH_FAILED** (Disabled) | 36 / 36 keys `400` |
| `nabh` | Configured `.env` URL | `bearer` | **AUTH_FAILED** (Disabled) | 20 / 20 keys `401` |
| `requesty` | Configured `.env` URL | `bearer` | **RATE_LIMITED / AUTH_FAILED** (Disabled) | 15 `403`, 3 `402` on chat |
| `openrouter` | `https://openrouter.ai/api/v1` | `bearer` | **RATE_LIMITED / Unfunded** (Disabled) | Paid `402`, `:free` `403` |
