# Native Tool Calling Pipeline

- **Opaque Tool Arguments**: `cleanToolArgumentArtifacts()` removes only leaked transport channel/DSML wrappers (`<|channel|>`, `<|DSML|>`), preserving `<|endoftext|>`, `<|im_start|>`, Tamil/Unicode, regexes, backslashes, escaped quotes, and JSON literals.
- **Stable Identifiers**: `OpenAICompatibleAdapter.chatStream()` assigns a stable `call_*` ID once per `tcIndex` on the first delta and never emits conflicting late upstream IDs.
- **Parallel & Missing-Index Support**: Tracks `fallbackIdToIndex` and `activeFallbackToolIndex` when upstreams omit `tc.index`.
- **Pseudo-Tool Guard (`tool-guard.ts`)**: Buffers initial tool delta until `name` arrives so undeclared hallucinated stop tools (`finish`, `final`, `attempt_completion`) never leak `ev.id` to coding agents.
- **Honest Finish Reasons**: `resolveFinishReason()` preserves `length` and `content_filter` even when tool calls are present, and `chatStream()` throws `stream_interrupted` if an upstream closes before `[DONE]` or `finish_reason`.
