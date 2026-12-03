/**
 * Guards coding-agent streams and non-streaming completions against undeclared
 * pseudo-tools hallucinated by upstream open-weight models (for example calling
 * `finish`, `final`, `complete`, `done`, or `attempt_completion` when those tools
 * were not declared in the client's `tools` list).
 */

const HALLUCINATED_STOP_TOOLS = new Set([
  "finish",
  "final",
  "complete",
  "completed",
  "task_complete",
  "attempt_completion",
  "done",
  "reply",
  "commentary",
  "analysis",
]);

export function extractDeclaredToolNames(tools: unknown[] | undefined): Set<string> {
  const names = new Set<string>();
  if (!Array.isArray(tools)) return names;
  for (const t of tools) {
    if (!t || typeof t !== "object") continue;
    const obj = t as Record<string, unknown>;
    const fn = obj.function as Record<string, unknown> | undefined;
    const rawName = typeof fn?.name === "string" ? fn.name : typeof obj.name === "string" ? obj.name : undefined;
    if (rawName && rawName.trim()) {
      names.add(rawName.trim());
    }
  }
  return names;
}

export function isUndeclaredPseudoTool(name: string | undefined, declaredToolNames: Set<string>): boolean {
  if (!name || declaredToolNames.size === 0) return false;
  const trimmed = name.trim();
  if (!trimmed || declaredToolNames.has(trimmed)) return false;
  return HALLUCINATED_STOP_TOOLS.has(trimmed.toLowerCase());
}

export function extractTextFromSuppressedToolArgs(argsRaw: unknown): string {
  if (!argsRaw) return "";
  let parsed: Record<string, unknown> | null = null;
  if (typeof argsRaw === "string") {
    const trimmed = argsRaw.trim();
    if (!trimmed) return "";
    try {
      const val = JSON.parse(trimmed);
      if (val && typeof val === "object" && !Array.isArray(val)) {
        parsed = val as Record<string, unknown>;
      }
    } catch {
      return "";
    }
  } else if (typeof argsRaw === "object" && !Array.isArray(argsRaw)) {
    parsed = argsRaw as Record<string, unknown>;
  }
  if (!parsed) return "";

  for (const key of ["summary", "message", "result", "response", "answer", "output", "text", "content", "reason"]) {
    const v = parsed[key];
    if (typeof v === "string" && v.trim()) {
      return v.trim();
    }
  }
  return "";
}

export function filterNonStreamingToolCalls<T extends { function?: { name?: string; arguments?: unknown } }>(
  toolCalls: T[],
  declaredToolNames: Set<string>,
): { kept: T[]; extractedText: string } {
  if (declaredToolNames.size === 0 || toolCalls.length === 0) {
    return { kept: toolCalls, extractedText: "" };
  }
  const kept: T[] = [];
  const texts: string[] = [];
  for (const tc of toolCalls) {
    const name = tc.function?.name;
    if (isUndeclaredPseudoTool(name, declaredToolNames)) {
      const txt = extractTextFromSuppressedToolArgs(tc.function?.arguments);
      if (txt) texts.push(txt);
      continue;
    }
    kept.push(tc);
  }
  return { kept, extractedText: texts.join("\n\n") };
}
