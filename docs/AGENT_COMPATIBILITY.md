# Coding Agent Compatibility Matrix

| Client | Protocol | Base URL | Streaming | Native Tools | Status (Mock / Contract Verified) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Cline / Roo Code** | OpenAI Chat | `https://www.prorouter.in/v1` | Yes | Yes | **Verified** (`agent-compatibility-matrix.test.ts`, `coding-agent-full-roundtrip.test.ts`) |
| **Claude Code** | Anthropic Messages | `https://www.prorouter.in` (or `/v1` rewrite) | Yes | Yes | **Verified** (`anthropic-messages-protocol.test.ts`, `public-gateway-auth.test.ts`) |
| **Cursor / Continue / Aider** | OpenAI Chat | `https://www.prorouter.in/v1` | Yes | Yes | **Verified** (OpenAI contract + SSE tests) |
| **Codex / Responses Clients** | OpenAI Responses | `https://www.prorouter.in/v1/responses` | Yes | Yes | **Verified** (Stateless explicit error on `previous_response_id`) |
| **OpenAI / Anthropic SDKs** | OpenAI / Anthropic | `https://www.prorouter.in/v1` | Yes | Yes | **Verified** |
