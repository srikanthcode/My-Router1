# Streaming Protocol & SSE Engine

- **Incremental Parsing (`parseSse` in `packages/providers/src/adapter.ts`)**: Handles UTF-8 multi-byte boundaries, CRLF/LF endings, multi-line `data:` fields, comments/heartbeats, and arbitrary TCP chunk splits.
- **Cancellation & Idle Timeouts**: Connects `request.signal` and `reply.raw.on("close")` to an `AbortController` passed to upstream `fetch` and `acquireSlot`, paired with per-chunk `streamIdleTimeoutMs`.
- **Single-Emission Guarantees**: Never emits duplicate `[DONE]` markers, never falls back to another provider after first visible delta/tool chunk has been delivered, and fails cleanly if an upstream drops mid-tool-call.
