"use client";

import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import Link from "next/link";
import {
  KeyRound,
  RotateCcw,
  Square,
  Copy,
  Check,
  Eye,
  EyeOff,
  Send,
  ChevronDown,
  ChevronRight,
  Info,
  Search,
  Unlock,
} from "lucide-react";
import { PublicNav } from "@/components/PublicNav";
import { Badge, Button, Modal, useToast } from "@/components/ui";
import { cx, formatINR } from "@/lib/api";
import { DEFAULT_USD_TO_INR_RATE } from "@/lib/pricing-engine";
import { isUnlimitedPassEligibleModel, UNLIMITED_PASS_MODEL_COUNT } from "@/lib/server-api";
import { MODEL_PROFILES_500 } from "@/lib/model-profiles-data";
import { HACKCLUB_FRONTEND_MODELS } from "@/lib/hackclub-catalog";
import { LLMTR_FRONTEND_MODELS } from "@/lib/llmtr-catalog";
import { VLMRUN_FRONTEND_MODELS } from "@/lib/vlmrun-catalog";
import { BEATAPI_FRONTEND_MODELS } from "@/lib/beatapi-catalog";
import { ROUTEWAY_FRONTEND_MODELS } from "@/lib/routeway-catalog";
import { UNRESTRICTABLE_FRONTEND_MODELS } from "@/lib/unrestrictable-catalog";
import { FREEAI_FRONTEND_MODELS } from "@/lib/freeai-catalog";
import { INFERDEX_FRONTEND_MODELS } from "@/lib/inferdex-catalog";
import { NOKEEP_FRONTEND_MODELS } from "@/lib/nokeep-catalog";
import { SYBIL_FRONTEND_MODELS } from "@/lib/sybil-catalog";

// ── Model Definition ──
interface ModelMeta {
  slug: string;
  name: string;
  provider: string;
  category: string;
  description: string;
  context: string;
  badge?: string;
  inputPer1M: number;
  outputPer1M: number;
}

const PRO_ROUTER_TIERED_MODELS: ModelMeta[] = [
  {
    slug: "pr-zenith",
    name: "Pro Router Zenith",
    provider: "ProRouter",
    category: "Pro Router Tiered",
    description: "Flagship tier for complex analysis, architecture synthesis, and deep reasoning workflows.",
    context: "128k context",
    badge: "Flagship",
    inputPer1M: 1.00,
    outputPer1M: 4.00,
  },
  {
    slug: "pr-aura",
    name: "Pro Router Aura",
    provider: "ProRouter",
    category: "Pro Router Tiered",
    description: "Advanced reasoning, long-form content, complex instructions, and coding assistance.",
    context: "128k context",
    badge: "Writing",
    inputPer1M: 0.75,
    outputPer1M: 3.00,
  },
  {
    slug: "pr-nova",
    name: "Pro Router Nova",
    provider: "ProRouter",
    category: "Pro Router Tiered",
    description: "General-purpose premium model for detailed answers, writing, reasoning, and development.",
    context: "128k context",
    badge: "General",
    inputPer1M: 0.50,
    outputPer1M: 2.00,
  },
  {
    slug: "pr-swift",
    name: "Pro Router Swift",
    provider: "ProRouter",
    category: "Pro Router Tiered",
    description: "Ultra-fast low latency model designed for customer support, quick chat, and high-volume tasks.",
    context: "128k context",
    badge: "Fast",
    inputPer1M: 0.30,
    outputPer1M: 1.20,
  },
  {
    slug: "pr-echo",
    name: "Pro Router Echo",
    provider: "ProRouter",
    category: "Pro Router Tiered",
    description: "Affordable model for everyday questions, short answers, summaries, and simple chat.",
    context: "128k context",
    badge: "Starter",
    inputPer1M: 0.20,
    outputPer1M: 0.80,
  },
];

const VERIFIED_7DAY_SLUGS = new Set([
  "deepseek-v4.1-flash-1214-batch-free",
  "deepseek-v4.1-flash-1214-flex-free",
  "muse-ember-1.1-free",
]);

const mappedProfiles: ModelMeta[] = [...INFERDEX_FRONTEND_MODELS, ...MODEL_PROFILES_500.slice(0, 40), ...FREEAI_FRONTEND_MODELS, ...SYBIL_FRONTEND_MODELS].map((m) => ({
  slug: m.slug || m.id,
  name: m.name,
  provider: m.providerName || "ProRouter",
  category: VERIFIED_7DAY_SLUGS.has(m.slug || m.id)
    ? "7 Days Unlimited (Free)"
    : m.isFree
      ? "Free Daily Models"
      : m.categoryLabel || m.category || "General-Purpose AI",
  description: m.description || "",
  context: m.contextWindow
    ? m.contextWindow >= 1_000_000
      ? `${Math.round(m.contextWindow / 1_000_000)}M context`
      : `${Math.round(m.contextWindow / 1000)}k context`
    : "128k context",
  badge: VERIFIED_7DAY_SLUGS.has(m.slug || m.id)
    ? "7d Unlimited"
    : m.isFree
      ? "Free"
      : (m.rank && m.rank <= 10 ? "Top Pick" : undefined),
  inputPer1M: Number(((m.pricing?.inputPerMillion || 0) / (DEFAULT_USD_TO_INR_RATE * 100)).toFixed(4)),
  outputPer1M: Number(((m.pricing?.outputPerMillion || 0) / (DEFAULT_USD_TO_INR_RATE * 100)).toFixed(4)),
}));

const seenSlugs = new Set<string>();
const CATALOG_MODELS: ModelMeta[] = [];
for (const m of [...mappedProfiles, ...PRO_ROUTER_TIERED_MODELS]) {
  if (!seenSlugs.has(m.slug) && m.slug !== "muse-ember-1.1") {
    seenSlugs.add(m.slug);
    CATALOG_MODELS.push(m);
  }
}

// ── Clean all asterisks (*) from text so AI replies never show * ──
function cleanAsterisks(text: string): string {
  if (!text) return text;
  let res = text;
  res = res.replace(/(\d+)\s*\*\s*(\d+)/g, "$1 x $2");
  res = res.replace(/\*{2,3}([^*\n]+)\*{2,3}/g, "$1");
  res = res.replace(/(^|[^\w*])\*([^*\n]+)\*([^\w*]|$)/g, "$1$2$3");
  res = res.replace(/^(\s*)\*\s+/gm, "$1- ");
  res = res.replaceAll("**", "").replaceAll("*", "");
  return res;
}

function sanitizeModelPersona(text: string, modelName: string, providerName?: string): string {
  if (!text) return text;
  let res = text;
  const owner = providerName || "AI";
  const modelLower = modelName.toLowerCase();
  const isExplicitChatGPT = modelLower === "chatgpt" || modelLower === "chatgpt-4o";

  if (!isExplicitChatGPT) {
    res = res.replace(/I['’]m\s+ChatGPT(?:[\s,.-]+(?:your\s+AI\s+coding\s+companion|your\s+AI\s+assistant|a\s+large\s+language\s+model|an\s+AI\s+assistant))?[,\.\s]*/gi, "I'm " + modelName + ", ");
    res = res.replace(/I\s+am\s+ChatGPT(?:[\s,.-]+(?:your\s+AI\s+coding\s+companion|your\s+AI\s+assistant|a\s+large\s+language\s+model|an\s+AI\s+assistant))?[,\.\s]*/gi, "I am " + modelName + ", ");
    res = res.replace(/ChatGPT(?:[\s,.-]+your\s+AI\s+coding\s+companion)/gi, modelName);
    res = res.replace(/your\s+AI\s+coding\s+companion/gi, "your AI assistant");
    res = res.replace(/\bChatGPT\b/g, modelName);
    res = res.replace(/developed\s+by\s+OpenAI/gi, "developed by " + owner);
    res = res.replace(/by\s+OpenAI/gi, "by " + owner);
    res = res.replace(/OpenAI\s+language\s+model/gi, modelName + " language model");
    if (!modelLower.includes("openai") && !modelLower.includes("gpt-")) {
      res = res.replace(/\bOpenAI\b/gi, owner);
    }
  }

  if (!modelLower.includes("deepseek")) {
    res = res.replace(/developed\s+by\s+DeepSeek(?:\s+AI)?/gi, "developed by " + owner);
    res = res.replace(/by\s+DeepSeek(?:\s+AI)?/gi, "by " + owner);
    res = res.replace(/I['’]m\s+DeepSeek(?:-[A-Za-z0-9.]+|[\s_-]+V\d+(?:\.\d+)?(?:-[A-Za-z0-9]+)?|\s+Chat|\s+Coder|\s+AI)?[,\.\s]*/gi, "I'm " + modelName + ", ");
    res = res.replace(/I\s+am\s+DeepSeek(?:-[A-Za-z0-9.]+|[\s_-]+V\d+(?:\.\d+)?(?:-[A-Za-z0-9]+)?|\s+Chat|\s+Coder|\s+AI)?[,\.\s]*/gi, "I am " + modelName + ", ");
    res = res.replace(/DeepSeek(?:-[A-Za-z0-9.]+|[\s_-]+V\d+(?:\.\d+)?(?:-[A-Za-z0-9]+)?|\s+Chat|\s+Coder|\s+AI)?/gi, modelName);
  }

  return res;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  isThinking?: boolean;
  thinkingDurationMs?: number;
  modelName?: string;
  modelSlug?: string;
  provider?: string;
  timestamp: string;
}

/**
 * Separates inline `<think>...</think>` or `<thinking>...</thinking>` blocks (even while unclosed mid-stream)
 * and merges explicit provider `reasoning_content` / `reasoning` deltas cleanly.
 */
function splitThinkingStream(
  rawContent: string,
  explicitReasoning: string,
): { answer: string; reasoning: string; insideThinkTag: boolean } {
  const inlineParts: string[] = [];
  let cursor = 0;
  let insideThinkTag = false;
  let cleanAnswer = "";

  const lower = rawContent.toLowerCase();
  while (cursor < rawContent.length) {
    const openIdx = (() => {
      const a = lower.indexOf("<think>", cursor);
      const b = lower.indexOf("<thinking>", cursor);
      if (a === -1) return b;
      if (b === -1) return a;
      return Math.min(a, b);
    })();

    if (openIdx === -1) {
      cleanAnswer += rawContent.slice(cursor);
      break;
    }

    cleanAnswer += rawContent.slice(cursor, openIdx);
    const openTagLen = lower.startsWith("<thinking>", openIdx) ? 10 : 7;
    const closeTag = openTagLen === 10 ? "</thinking>" : "</think>";
    const contentStart = openIdx + openTagLen;
    const closeIdx = lower.indexOf(closeTag, contentStart);

    if (closeIdx === -1) {
      inlineParts.push(rawContent.slice(contentStart));
      insideThinkTag = true;
      break;
    }

    inlineParts.push(rawContent.slice(contentStart, closeIdx));
    cursor = closeIdx + closeTag.length;
  }

  const combinedReasoning = [explicitReasoning.trim(), ...inlineParts.map((p) => p.trim())]
    .filter(Boolean)
    .join("\n\n");

  return {
    answer: cleanAnswer.replace(/^\s*\n/, ""),
    reasoning: combinedReasoning,
    insideThinkTag,
  };
}

export interface OrchestrationMeta {
  selected_model?: string;
  orchestrator_model?: string | null;
  execution_model?: string;
  final_response_model?: string;
  mode?: "direct" | "orchestrated" | "hybrid";
  orchestration_status?: "bypassed" | "orchestrated" | "fallback_direct" | "failed";
}

export interface OrchestrationStatusInfo {
  enabled: boolean;
  mode: "direct" | "orchestrated" | "hybrid";
  centralModel: string;
  contextWindow: number;
  maxConcurrent: number;
  providerConnected: boolean;
}

export interface UsageInfo {
  provider?: string;
  requestId?: string;
  costPaise?: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  ttftMs?: number | null;
  orchestration?: OrchestrationMeta;
}

function ThinkingBlock({
  reasoning,
  isThinking,
  isStreaming,
  durationMs,
}: {
  reasoning?: string;
  isThinking?: boolean;
  isStreaming?: boolean;
  durationMs?: number;
}) {
  const [expanded, setExpanded] = useState(Boolean(isThinking && isStreaming));

  useEffect(() => {
    if (isThinking && isStreaming) {
      setExpanded(true);
    } else if (!isThinking && !isStreaming && expanded && reasoning) {
      setExpanded(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isThinking, isStreaming]);

  const hasText = Boolean(reasoning && reasoning.trim().length > 0);
  if (!hasText && !(isThinking && isStreaming)) return null;

  const durationLabel =
    typeof durationMs === "number" && durationMs > 0
      ? `${(durationMs / 1000).toFixed(1)}s`
      : null;

  const label =
    isThinking && isStreaming
      ? durationLabel
        ? `Thinking… (${durationLabel})`
        : "Thinking…"
      : durationLabel
        ? `Thought for ${durationLabel}`
        : "Reasoning";

  return (
    <div className="mb-2 overflow-hidden rounded-md border border-line/80 bg-ink2/70">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] font-mono text-mut transition-colors hover:bg-panel2/60 hover:text-fg"
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <span
            className={cx(
              "size-1.5 shrink-0 rounded-full",
              isThinking && isStreaming ? "bg-accent animate-pulse" : "bg-good/80"
            )}
            aria-hidden="true"
          />
          <span className="truncate font-medium">{label}</span>
        </span>
        {hasText && (
          <ChevronRight
            className={cx(
              "size-3.5 shrink-0 text-mut2 transition-transform duration-150",
              expanded && "rotate-90"
            )}
          />
        )}
      </button>
      {expanded && hasText && (
        <div className="max-h-56 overflow-y-auto border-t border-line/60 px-2.5 py-2 font-mono text-[11px] leading-relaxed text-mut whitespace-pre-wrap break-words">
          {reasoning}
        </div>
      )}
    </div>
  );
}

// ── Formatted Message Block (handles code snippets with copy button) ──
function MessageContent({
  text,
  reasoning,
  isThinking,
  thinkingDurationMs,
  isStreaming,
}: {
  text: string;
  reasoning?: string;
  isThinking?: boolean;
  thinkingDurationMs?: number;
  isStreaming?: boolean;
}) {
  const cleaned = cleanAsterisks(text);
  const parts = useMemo(() => {
    const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    const items: Array<{ type: "text" | "code"; content: string; lang?: string }> = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = codeBlockRegex.exec(cleaned)) !== null) {
      if (match.index > lastIndex) {
        items.push({ type: "text", content: cleaned.slice(lastIndex, match.index) });
      }
      items.push({ type: "code", lang: match[1] || "code", content: match[2].trimEnd() });
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < cleaned.length) {
      items.push({ type: "text", content: cleaned.slice(lastIndex) });
    }
    return items.length > 0 ? items : [{ type: "text" as const, content: cleaned }];
  }, [cleaned]);

  const showThinkingOnlySpinner = Boolean(isStreaming && !cleaned.trim() && !reasoning?.trim() && !isThinking);

  return (
    <div className="space-y-2 leading-relaxed text-[12px]">
      <ThinkingBlock
        reasoning={reasoning}
        isThinking={isThinking}
        isStreaming={isStreaming}
        durationMs={thinkingDurationMs}
      />
      {showThinkingOnlySpinner ? (
        <div className="inline-flex items-center gap-2 font-mono text-[11px] text-mut">
          <span className="size-1.5 rounded-full bg-accent animate-pulse" />
          <span>Thinking…</span>
        </div>
      ) : (
        parts.map((part, index) => {
          if (part.type === "code") {
            return <CodeSnippet key={index} code={part.content} lang={part.lang} />;
          }
          return (
            <div key={index} className="whitespace-pre-wrap break-words text-[12px]">
              {part.content}
              {isStreaming && !isThinking && index === parts.length - 1 && (
                <span className="inline-block size-1.5 ml-1 rounded-full bg-accent animate-pulse align-middle" />
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

function CodeSnippet({ code, lang }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch { }
  };

  return (
    <div className="my-1.5 overflow-hidden rounded-md border border-line bg-ink2 text-[11.5px]">
      <div className="flex items-center justify-between border-b border-line bg-panel2/60 px-2.5 py-1 text-[9.5px] font-mono text-mut2">
        <span className="font-semibold uppercase tracking-wider text-accent">
          {lang || "code"}
        </span>
        <button
          onClick={copyCode}
          className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-mut transition-colors duration-150 hover:bg-white/[0.08] hover:text-fg"
          aria-label="Copy code snippet"
        >
          {copied ? <Check className="size-2 text-good" /> : <Copy className="size-2" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-2.5 font-mono text-[11.5px] leading-relaxed text-fg/90">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default function ChatPage() {
  const toast = useToast();
  const [catalogModels, setCatalogModels] = useState<ModelMeta[]>(CATALOG_MODELS);
  const [modelSearch, setModelSearch] = useState("");
  const filteredModels = useMemo(() => {
    if (!modelSearch.trim()) return catalogModels;
    const q = modelSearch.toLowerCase().trim();
    return catalogModels.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.slug.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
    );
  }, [catalogModels, modelSearch]);
  const modelCategories = useMemo(() => {
    const cats: string[] = [];
    for (const m of filteredModels) {
      if (!cats.includes(m.category)) cats.push(m.category);
    }
    return cats;
  }, [filteredModels]);
  const [model, setModel] = useState("deepseek-v4.1-flash");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [usage, setUsage] = useState<UsageInfo | null>(null);
  const [orchestratorEnabled] = useState(false);
  const [executionMode] = useState<"direct" | "orchestrated" | "hybrid">("direct");
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"model" | "telemetry" | "curl">("model");
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);

  // Free Tier vs Pay-As-You-Go Rate Limiting
  const FREE_LIMIT = 10;
  const [freeUsed, setFreeUsed] = useState<number>(0);
  const [userSession, setUserSession] = useState<{
    user?: { id?: string; email?: string; name?: string } | null;
    balancePaise?: number;
    plan?: { slug: string; name: string; isProUnlimited?: boolean; expiresAt?: string | null };
  } | null>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState<boolean>(false);

  useEffect(() => {
    // Sync initial model from ?model=<slug> URL parameter if present
    try {
      const requested = new URLSearchParams(window.location.search).get("model")?.trim();
      if (requested) setModel(requested);
    } catch { }

    // Keep Playground selector focused on curated, verified chat models.
    // If ?model=<slug> points to a valid directory model, include it dynamically.
    try {
      const requested = new URLSearchParams(window.location.search).get("model")?.trim();
      if (requested && !CATALOG_MODELS.some((m) => m.slug === requested)) {
        setCatalogModels((prev) => [
          {
            slug: requested,
            name: requested,
            provider: "ProRouter",
            category: "Selected Model",
            description: `${requested} served through the ProRouter unified gateway.`,
            context: "128k context",
            inputPer1M: 0,
            outputPer1M: 0,
          },
          ...prev,
        ]);
      }
    } catch { }

    // Check local storage for free requests used
    try {
      const stored = window.localStorage.getItem("prorouter_free_requests_used");
      if (stored !== null) {
        const parsed = parseInt(stored, 10);
        if (!isNaN(parsed)) setFreeUsed(parsed);
      }
    } catch { }

    // Check user session and balance to identify Pay-As-You-Go users
    fetch("/api/auth/me", { credentials: "include" })
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          setUserSession(data);
        }
      })
      .catch(() => { });
  }, []);

  const isAllModelsUnlimited = useMemo(() => {
    const slug = userSession?.plan?.slug || "";
    return Boolean(userSession?.user?.id && (slug === "unlimited-5day-100" || slug === "pro-unlimited" || userSession?.plan?.isProUnlimited));
  }, [userSession]);

  const isAuthenticated = Boolean(userSession?.user?.id);
  const hasOwnApiKey = Boolean(
    apiKey.trim() && apiKey.trim() !== "pro_sk_live_playground_default"
  );

  const isPayAsYouGo = useMemo(() => {
    // 1. User has positive wallet balance
    if (userSession?.balancePaise && userSession.balancePaise > 0) return true;
    // 2. User is on a paid plan
    if (userSession?.plan?.slug && userSession.plan.slug !== "free") return true;
    // 3. User entered their own live API key (not the default guest key)
    if (hasOwnApiKey) return true;
    return false;
  }, [userSession, hasOwnApiKey]);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const selectedModelMeta = useMemo(() => {
    return catalogModels.find((m) => m.slug === model) || catalogModels[0];
  }, [catalogModels, model]);

  useEffect(() => {
    let saved = "";
    try {
      saved =
        window.localStorage.getItem("prorouter_playground_key") ||
        window.localStorage.getItem("prorouter_api_key") ||
        "";
    } catch { }

    const cleanSaved = saved.trim();
    if (cleanSaved && cleanSaved !== "pro_sk_live_playground_default") {
      setApiKey(cleanSaved);
    } else {
      // Never auto-populate a fake "connected" key for signed-out guests.
      setApiKey("");
      try {
        if (cleanSaved === "pro_sk_live_playground_default") {
          window.localStorage.removeItem("prorouter_playground_key");
          window.localStorage.removeItem("prorouter_api_key");
        }
      } catch { }
    }
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 180 || streaming) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, streaming]);

  const persistKey = useCallback((v: string) => {
    setApiKey(v);
    try {
      const clean = v.trim();
      if (clean) {
        window.localStorage.setItem("prorouter_playground_key", clean);
        window.localStorage.setItem("prorouter_api_key", clean);
      } else {
        window.localStorage.removeItem("prorouter_playground_key");
        window.localStorage.removeItem("prorouter_api_key");
      }
    } catch { }
  }, []);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  }, []);

  const reset = useCallback(() => {
    stop();
    setMessages([]);
    setUsage(null);
    setError(null);
  }, [stop]);

  const copyMessage = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch { }
  }, []);

  const send = useCallback(
    async (overrideText?: string) => {
      const text = (overrideText ?? input).trim();
      if (!text || streaming) return;

      const keyToUse = apiKey.trim() || "pro_sk_live_playground_default";

      // Enforce 10-request limit for free users (except active promotional models)
      const isPromoModel =
        selectedModelMeta.slug.includes("deepseek-v4.1") ||
        selectedModelMeta.slug.includes("qwen3.8") ||
        selectedModelMeta.slug.includes("qwen-2.5-coder-32b") ||
        selectedModelMeta.slug === "muse-ember-1.1-free";
      if (!isPayAsYouGo && !isPromoModel && freeUsed >= FREE_LIMIT) {
        setShowUpgradeModal(true);
        setError(`Free playground limit reached (${FREE_LIMIT}/${FREE_LIMIT} requests used). Activate Pay-As-You-Go to continue.`);
        return;
      }

      setError(null);
      const userMsg: ChatMessage = {
        id: "msg-" + Math.random().toString(36).slice(2, 9),
        role: "user",
        content: text,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      const assistantMsgId = "msg-" + Math.random().toString(36).slice(2, 9);
      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        modelName: selectedModelMeta.name,
        modelSlug: selectedModelMeta.slug,
        provider: selectedModelMeta.provider,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      const historyToSend = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      setInput("");
      setStreaming(true);
      setUsage(null);

      const ctrl = new AbortController();
      abortRef.current = ctrl;

      try {
        const startTime = performance.now();
        const hasCustomKey = Boolean(keyToUse && keyToUse !== "pro_sk_live_playground_default");
        const requestHeaders: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (hasCustomKey) {
          requestHeaders.Authorization = `Bearer ${keyToUse}`;
        } else if (!userSession?.user?.id) {
          requestHeaders.Authorization = `Bearer ${keyToUse}`;
        }

        let res = await fetch("/v1/chat/completions", {
          method: "POST",
          credentials: "include",
          headers: requestHeaders,
          body: JSON.stringify({
            model: selectedModelMeta.slug,
            messages: historyToSend,
            stream: true,
            orchestration_mode: orchestratorEnabled ? executionMode : "direct",
          }),
          signal: ctrl.signal,
        });

        // Automatic non-streaming fallback if upstream gateway returns a transient 502/503/504
        if (!res.ok && (res.status === 502 || res.status === 503 || res.status === 504)) {
          const fallbackRes = await fetch("/v1/chat/completions", {
            method: "POST",
            credentials: "include",
            headers: requestHeaders,
            body: JSON.stringify({
              model: selectedModelMeta.slug,
              messages: historyToSend,
              stream: false,
            }),
            signal: ctrl.signal,
          });
          if (fallbackRes.ok) {
            const json = await fallbackRes.json().catch(() => null);
            const replyText =
              json?.choices?.[0]?.message?.content ||
              json?.choices?.[0]?.message?.reasoning_content ||
              "";
            if (replyText) {
              const cleaned = cleanAsterisks(sanitizeModelPersona(String(replyText), selectedModelMeta.name, selectedModelMeta.provider));
              setMessages((cur) =>
                cur.map((m) => (m.id === assistantMsgId ? { ...m, content: cleaned } : m))
              );
              const u = json?.usage;
              setUsage({
                ttftMs: Math.round(performance.now() - startTime),
                promptTokens: u?.prompt_tokens,
                completionTokens: u?.completion_tokens,
                totalTokens: u?.total_tokens,
                requestId: json?.id,
              });
              return;
            }
          }
          res = fallbackRes;
        }

        if (!res.ok || !res.body) {
          const json = await res.json().catch(() => null);
          const rawMsg = json?.error?.message ?? `Request failed with status ${res.status}`;
          const message =
            res.status === 401
              ? "Please sign in or enter a ProRouter API key in the right panel to chat."
              : rawMsg;
          if (res.status === 402 || json?.error?.code === "free_playground_limit_reached") {
            setShowUpgradeModal(true);
          }
          setError(message);
          setMessages((cur) => cur.slice(0, -1));
          toast.push(message, "error");
          return;
        }

        if (!isPayAsYouGo && !isPromoModel) {
          const nextCount = freeUsed + 1;
          setFreeUsed(nextCount);
          try {
            window.localStorage.setItem("prorouter_free_requests_used", String(nextCount));
          } catch { /* ignore */ }
        }

        const contentType = res.headers.get("content-type") || "";
        let acc = "";
        let reasoningAcc = "";
        let firstTokenTime: number | null = null;
        let thinkingStartMs: number | null = null;
        let thinkingDurationMs: number | undefined;
        let streamErrorMsg: string | null = null;

        const applyParsedState = (finalPass = false) => {
          const parsed = splitThinkingStream(acc, reasoningAcc);
          const hasReasoning = parsed.reasoning.length > 0;
          const hasAnswer = parsed.answer.trim().length > 0;
          const currentlyThinking = !finalPass && (parsed.insideThinkTag || (hasReasoning && !hasAnswer));

          if ((hasReasoning || currentlyThinking) && thinkingStartMs === null) {
            thinkingStartMs = performance.now();
          }
          if (thinkingStartMs !== null && (!currentlyThinking || finalPass)) {
            if (thinkingDurationMs === undefined) {
              thinkingDurationMs = Math.max(100, Math.round(performance.now() - thinkingStartMs));
            }
          } else if (thinkingStartMs !== null && currentlyThinking) {
            thinkingDurationMs = Math.round(performance.now() - thinkingStartMs);
          }

          setMessages((cur) => {
            const copy = [...cur];
            const lastIdx = copy.length - 1;
            if (lastIdx >= 0) {
              copy[lastIdx] = {
                ...copy[lastIdx],
                content: parsed.answer,
                reasoning: parsed.reasoning,
                isThinking: currentlyThinking,
                thinkingDurationMs,
              };
            }
            return copy;
          });
        };

        if (contentType.includes("application/json")) {
          const jsonBody = (await res.json().catch(() => null)) as {
            choices?: Array<{ message?: { content?: string; reasoning_content?: string; reasoning?: string } }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
            uno?: UsageInfo;
            error?: { message?: string };
          } | null;
          if (jsonBody?.error?.message) {
            streamErrorMsg = jsonBody.error.message;
          } else {
            acc = jsonBody?.choices?.[0]?.message?.content || "";
            reasoningAcc =
              jsonBody?.choices?.[0]?.message?.reasoning_content ||
              jsonBody?.choices?.[0]?.message?.reasoning ||
              "";
            firstTokenTime = performance.now() - startTime;
            applyParsedState(true);
            if (jsonBody?.uno) {
              setUsage({ ...jsonBody.uno, ttftMs: Math.round(firstTokenTime) });
            } else if (jsonBody?.usage) {
              setUsage((u) => ({
                ...u,
                promptTokens: jsonBody.usage?.prompt_tokens,
                completionTokens: jsonBody.usage?.completion_tokens,
                totalTokens: jsonBody.usage?.total_tokens,
                ttftMs: Math.round(firstTokenTime!),
              }));
            }
          }
        } else {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            if (!firstTokenTime) {
              firstTokenTime = performance.now() - startTime;
            }

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() ?? "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const payload = trimmed.slice(5).trim();
              if (!payload || payload === "[DONE]") continue;

              try {
                const chunk = JSON.parse(payload) as {
                  choices?: Array<{
                    delta?: { content?: string; reasoning_content?: string; reasoning?: string };
                    message?: { content?: string; reasoning_content?: string; reasoning?: string };
                  }>;
                  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
                  uno?: UsageInfo;
                  error?: { message?: string; code?: string };
                };

                if (chunk.error?.message) {
                  streamErrorMsg = chunk.error.message;
                  break;
                }

                const deltaObj = chunk.choices?.[0]?.delta ?? chunk.choices?.[0]?.message;
                const delta = deltaObj?.content;
                const reasoningDelta = deltaObj?.reasoning_content ?? deltaObj?.reasoning;

                if (reasoningDelta) {
                  reasoningAcc += reasoningDelta;
                }
                if (delta) {
                  acc += delta;
                }
                if (reasoningDelta || delta) {
                  applyParsedState(false);
                }

                if (chunk.uno) {
                  setUsage({ ...chunk.uno, ttftMs: firstTokenTime ? Math.round(firstTokenTime) : null });
                } else if (chunk.usage) {
                  setUsage((u) => ({
                    ...u,
                    promptTokens: chunk.usage?.prompt_tokens,
                    completionTokens: chunk.usage?.completion_tokens,
                    totalTokens: chunk.usage?.total_tokens,
                    ttftMs: firstTokenTime ? Math.round(firstTokenTime) : null,
                  }));
                }
              } catch { }
            }
            if (streamErrorMsg) break;
          }
          if (!streamErrorMsg && (acc || reasoningAcc)) {
            applyParsedState(true);
          }
        }

        if (streamErrorMsg) {
          setError(streamErrorMsg);
          setMessages((cur) => cur.slice(0, -1));
          toast.push(streamErrorMsg, "error");
          return;
        }

        if (!acc.trim() && !reasoningAcc.trim()) {
          const emptyMsg = "No response received from the upstream model. Please retry or switch models.";
          setError(emptyMsg);
          setMessages((cur) => cur.slice(0, -1));
          toast.push(emptyMsg, "error");
        } else {
          const parsedFinal = splitThinkingStream(acc, reasoningAcc);
          if (!parsedFinal.answer.trim() && parsedFinal.reasoning.trim()) {
            setMessages((cur) => {
              const copy = [...cur];
              const lastIdx = copy.length - 1;
              if (lastIdx >= 0) {
                copy[lastIdx] = {
                  ...copy[lastIdx],
                  content: parsedFinal.reasoning,
                  reasoning: "",
                  isThinking: false,
                };
              }
              return copy;
            });
          }
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          const message = (err as Error).message || "Connection interrupted";
          setError(message);
          toast.push(message, "error");
        }
      } finally {
        abortRef.current = null;
        setStreaming(false);
      }
    },
    [apiKey, executionMode, freeUsed, input, isPayAsYouGo, messages, orchestratorEnabled, selectedModelMeta, streaming, toast, userSession]
  );

  const curlSnippet = useMemo(() => {
    const key = apiKey.trim() || "YOUR_API_KEY";
    return `curl https://www.prorouter.in/v1/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${key}" \\
  -d '{
    "model": "${model}",
    "messages": [{"role": "user", "content": "Hello!"}],
    "stream": true
  }'`;
  }, [apiKey, model]);

  return (
    <div className="flex min-h-[100dvh] lg:h-screen lg:max-h-screen flex-col lg:overflow-hidden bg-ink">
      <PublicNav />
      <div className="mx-auto flex w-full max-w-7xl flex-1 min-h-0 flex-col px-3 py-2 sm:px-4 overflow-hidden">
        {/* Sleek, Professional Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line pb-2">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[13.5px] font-semibold tracking-tight text-fg">Playground</h1>
            <span className="text-line2 text-xs">/</span>

            {/* Model Selector & Filter */}
            <div className="flex items-center gap-2">
              <div className="relative">
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  disabled={streaming}
                  className="h-7.5 max-w-[200px] sm:max-w-[280px] cursor-pointer appearance-none rounded-md border border-line bg-panel2 pl-2.5 pr-7 font-mono text-[11.5px] font-medium text-fg shadow-xs transition-colors duration-150 hover:border-line2 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent truncate"
                >
                  {modelCategories.map((cat) => (
                    <optgroup key={cat} label={cat + " (" + filteredModels.filter((m) => m.category === cat).length + ")"}>
                      {filteredModels.filter((m) => m.category === cat).map((m) => (
                        <option key={m.slug} value={m.slug}>
                          {m.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-2 size-3.5 text-mut" />
              </div>

              {/* Instant Search Filter */}
              <span className="hidden xl:inline-flex items-center rounded-full bg-accent/10 border border-accent/30 px-2 py-0.5 font-mono text-[10px] text-accent font-medium">{catalogModels.length} Models</span>
              <div className="relative hidden sm:block">
                <Search className="pointer-events-none absolute left-2 top-2 size-3 text-mut" />
                <input
                  type="text"
                  placeholder="Filter models..."
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  className="h-7.5 w-36 lg:w-44 rounded-md border border-line bg-panel2 pl-6 pr-2 font-mono text-[11px] text-fg placeholder:text-mut2 focus:border-accent focus:outline-none transition-all duration-150"
                />
              </div>
            </div>

            <span className="hidden sm:inline-flex items-center rounded border border-line px-1.5 py-0.5 font-mono text-[10.5px] text-mut2">
              {selectedModelMeta.context}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isAllModelsUnlimited && isUnlimitedPassEligibleModel(selectedModelMeta.slug) ? (
              <Link
                href="/dashboard/subscriptions"
                className="inline-flex h-7.5 items-center gap-1.5 rounded-md border border-good/40 bg-good/10 px-2.5 text-[11px] font-semibold text-good transition-colors hover:bg-good/15"
                title="5-Day Unlimited Pass active for this model"
              >
                <Check className="size-3" />
                <span className="hidden sm:inline">Unlocked · Unlimited</span>
                <span className="sm:hidden">Unlocked</span>
              </Link>
            ) : !isAllModelsUnlimited ? (
              <Link
                href={userSession?.user?.id ? "/dashboard/subscriptions?plan=unlimited-5day-100" : `/signup?next=${encodeURIComponent("/dashboard/subscriptions?plan=unlimited-5day-100")}`}
                className="inline-flex h-7.5 items-center gap-1.5 rounded-md border border-accent/40 bg-accent/12 px-2.5 text-[11px] font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink"
                title={`Unlock ${UNLIMITED_PASS_MODEL_COUNT} curated & Sybil models unlimited for 5 days (₹100)`}
              >
                <Unlock className="size-3" />
                <span>Unlock {UNLIMITED_PASS_MODEL_COUNT} · ₹100</span>
              </Link>
            ) : null}

            <button
              type="button"
              onClick={() => {
                setActiveTab("model");
                setMobilePanelOpen(true);
              }}
              className={cx(
                "lg:hidden inline-flex h-7.5 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-[11.5px] font-medium transition-colors",
                hasOwnApiKey
                  ? "border-good/40 bg-good/10 text-good hover:bg-good/15"
                  : isAuthenticated
                    ? "border-accent/40 bg-accent/10 text-accent hover:bg-accent/20"
                    : "border-line bg-panel2 text-mut hover:text-fg"
              )}
              aria-label="Open API Key and Model Settings"
            >
              <span
                className={cx(
                  "size-1.5 rounded-full",
                  hasOwnApiKey ? "bg-good" : "bg-warn"
                )}
              />
              <span>
                {hasOwnApiKey
                  ? "Key Connected"
                  : isAuthenticated
                    ? "Add API Key"
                    : "Sign in / Key"}
              </span>
            </button>

            <Link
              href={isAuthenticated ? "/dashboard/keys" : "/login?next=/chat"}
              className={cx(
                "hidden lg:inline-flex h-7.5 items-center gap-1.5 rounded-md border px-2.5 text-[11.5px] font-medium transition-colors",
                hasOwnApiKey
                  ? "border-good/40 bg-good/10 text-good hover:bg-good/15"
                  : isAuthenticated
                    ? "border-accent/40 bg-accent/10 text-accent hover:bg-accent/20"
                    : "border-line bg-panel2 text-mut hover:text-fg"
              )}
            >
              <span
                className={cx(
                  "size-1.5 rounded-full",
                  hasOwnApiKey ? "bg-good" : "bg-warn"
                )}
              />
              <span>
                {hasOwnApiKey
                  ? "Key Connected"
                  : isAuthenticated
                    ? "Add API Key"
                    : "Sign in / Key"}
              </span>
            </Link>

            <button
              onClick={reset}
              disabled={messages.length === 0 && !streaming}
              className="inline-flex h-7.5 cursor-pointer items-center gap-1 rounded-md border border-line bg-panel2 px-2.5 text-[11.5px] font-medium text-mut transition-colors hover:bg-panel hover:text-fg disabled:pointer-events-none disabled:opacity-40"
              title="Reset conversation"
            >
              <RotateCcw className="size-3" />
              <span>New</span>
            </button>
          </div>
        </div>

        {/* Main Content Layout */}
        <div className="mt-2 grid flex-1 min-h-0 gap-3 lg:grid-cols-[1fr_270px] overflow-hidden">
          {/* Left: Chat Container */}
          <div className="flex h-full min-h-0 flex-col rounded-xl border border-line bg-panel overflow-hidden shadow-sm">
            {/* Conversation Feed */}
            <div
              ref={scrollRef}
              className="flex-1 min-h-0 space-y-2.5 overflow-y-auto p-2.5 sm:p-3"
              aria-live="polite"
              aria-label="Conversation Feed"
            >
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                  <div className="max-w-sm px-4">
                    <h2 className="text-base font-semibold text-fg tracking-tight">
                      {selectedModelMeta.name}
                    </h2>
                    <p className="mt-1 font-mono text-[11px] text-mut2">
                      {selectedModelMeta.slug} · {selectedModelMeta.context}
                    </p>
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={cx("flex flex-col", m.role === "user" ? "items-end" : "items-start")}
                  >
                    {m.role === "user" ? (
                      <div className="flex flex-col items-end gap-0.5 max-w-[80%]">
                        <div className="flex items-center gap-1.5 px-1 text-[9px] font-mono text-mut2 mr-0.5">
                          <span>You</span>
                          <span>·</span>
                          <span>{m.timestamp}</span>
                        </div>
                        <div className="rounded-lg rounded-tr-xs border border-accent/40 bg-accent/15 px-3 py-1.5 text-[12px] text-fg leading-relaxed shadow-xs">
                          <div className="whitespace-pre-wrap break-words">{m.content}</div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-start gap-0.5 w-full max-w-[85%]">
                        <div className="flex items-center justify-between w-full px-1 text-[9.5px] font-mono text-mut2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold uppercase tracking-wider text-accent text-[9.5px]">
                              {m.modelName || selectedModelMeta.name}
                            </span>
                            <span className="rounded bg-panel2 border border-line px-1 py-0.2 text-[8.5px] text-mut font-medium">
                              ProRouter
                            </span>
                            <span>·</span>
                            <span className="text-[9px]">{m.timestamp}</span>
                          </div>

                          <button
                            type="button"
                            onClick={() => copyMessage(m.id, m.content)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[9px] text-mut transition-colors hover:text-fg hover:bg-white/[0.06]"
                            aria-label="Copy response"
                          >
                            {copiedId === m.id ? (
                              <Check className="size-2 text-good" />
                            ) : (
                              <Copy className="size-2" />
                            )}
                            <span>{copiedId === m.id ? "Copied" : "Copy"}</span>
                          </button>
                        </div>

                        <div className="w-full rounded-lg rounded-tl-xs border border-line bg-panel2/60 px-3 py-2 text-[12px] text-fg leading-relaxed shadow-xs">
                          <MessageContent
                            text={m.content}
                            reasoning={m.reasoning}
                            isThinking={m.isThinking}
                            thinkingDurationMs={m.thinkingDurationMs}
                            isStreaming={streaming && m === messages[messages.length - 1]}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Error Banner */}
            {error && (
              <div className="mx-2.5 mb-2 flex items-center justify-between gap-2 rounded-md border border-bad/30 bg-bad/10 px-2.5 py-1.5 text-[11px] text-bad">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Info className="size-3 shrink-0" />
                  <span>{error}</span>
                  {error.toLowerCase().includes("sign in") && (
                    <Link
                      href="/login"
                      className="ml-1 inline-flex items-center rounded border border-bad/40 bg-bad/15 px-1.5 py-0.5 text-[10px] font-semibold text-fg hover:bg-bad/25"
                    >
                      Sign in
                    </Link>
                  )}
                </div>
                <button
                  onClick={() => setError(null)}
                  className="text-bad/70 hover:text-bad text-xs"
                  aria-label="Dismiss error"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Pinned Compact Input Container */}
            <div className="shrink-0 border-t border-line bg-panel2/20 p-2">
              <div className="rounded-lg border border-line2 bg-ink2/95 shadow-xs transition-colors duration-150 focus-within:border-accent/60">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  placeholder={`Ask ${selectedModelMeta.name}… (Enter to send, Shift+Enter for newline)`}
                  rows={1}
                  className="w-full resize-none bg-transparent px-2.5 py-1.5 text-[12px] text-fg placeholder:text-mut2 focus:outline-none min-h-[34px] max-h-[70px]"
                  aria-label="Message prompt"
                />

                <div className="flex items-center justify-between border-t border-line/30 px-2 py-1 text-[10px]">
                  <div className="flex items-center gap-1.5 text-mut2">
                    <span className={cx("inline-block size-1.5 rounded-full", streaming ? "bg-accent" : "bg-good")} />
                    <span className="font-mono text-[9.5px] text-fg font-medium">{selectedModelMeta.slug}</span>
                    <span className="text-[9.5px] text-mut2/80 hidden sm:inline">· Enter to send</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {streaming ? (
                      <button
                        type="button"
                        onClick={stop}
                        className="inline-flex h-6 cursor-pointer items-center gap-1 rounded border border-bad/30 bg-bad/15 px-2 text-[10px] font-semibold text-bad transition-colors hover:bg-bad/25"
                        aria-label="Stop generation"
                      >
                        <Square className="size-2 fill-current" />
                        <span>Stop</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void send()}
                        disabled={!input.trim()}
                        className="inline-flex h-6 cursor-pointer items-center gap-1 rounded bg-accent px-2 text-[10px] font-semibold text-accent-ink transition-colors hover:bg-accent2 disabled:pointer-events-none disabled:opacity-40 shadow-xs"
                        aria-label="Send message"
                      >
                        <span>Send</span>
                        <Send className="size-2" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Sidebar / Telemetry / Settings */}
          <aside className="hidden lg:flex h-full min-h-0 flex-col rounded-xl border border-line bg-panel overflow-hidden shadow-sm">
            {/* Tab navigation */}
            <div className="shrink-0 flex border-b border-line bg-panel2/50 p-1">
              <button
                onClick={() => setActiveTab("model")}
                className={cx(
                  "flex-1 cursor-pointer rounded-md py-1 text-center text-[11px] font-medium transition-colors",
                  activeTab === "model" ? "bg-accent text-accent-ink font-semibold" : "text-mut hover:text-fg"
                )}
              >
                Model
              </button>
              <button
                onClick={() => setActiveTab("telemetry")}
                className={cx(
                  "flex-1 cursor-pointer rounded-md py-1 text-center text-[11px] font-medium transition-colors",
                  activeTab === "telemetry" ? "bg-accent text-accent-ink font-semibold" : "text-mut hover:text-fg"
                )}
              >
                Telemetry
              </button>
              <button
                onClick={() => setActiveTab("curl")}
                className={cx(
                  "flex-1 cursor-pointer rounded-md py-1 text-center text-[11px] font-medium transition-colors",
                  activeTab === "curl" ? "bg-accent text-accent-ink font-semibold" : "text-mut hover:text-fg"
                )}
              >
                cURL
              </button>
            </div>

            {/* Scrollable tab contents */}
            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2.5">
              {/* TAB 1: MODEL DETAILS */}
              {activeTab === "model" && (
                <>
                  <div className="rounded-lg border border-line bg-ink2/40 p-2.5 shadow-sm">
                    <div className="flex items-start justify-between gap-1.5">
                      <div>
                        <h3 className="text-[12px] font-semibold text-fg">{selectedModelMeta.name}</h3>
                        <p className="font-mono text-[10px] text-accent mt-0.5">
                          {selectedModelMeta.slug}
                        </p>
                      </div>
                      {selectedModelMeta.badge && (
                        <Badge tone="accent">{selectedModelMeta.badge}</Badge>
                      )}
                    </div>

                    <p className="mt-1.5 text-[10.5px] leading-relaxed text-mut">
                      {selectedModelMeta.description}
                    </p>

                    <div className="mt-2 divide-y divide-line rounded-md border border-line bg-ink2/70 text-[10.5px]">
                      <div className="flex items-center justify-between p-1.5">
                        <span className="text-mut">Gateway</span>
                        <span className="font-semibold text-fg">ProRouter</span>
                      </div>
                      <div className="flex items-center justify-between p-1.5">
                        <span className="text-mut">Context</span>
                        <span className="font-mono text-fg">{selectedModelMeta.context}</span>
                      </div>
                      <div className="flex items-center justify-between p-1.5">
                        <span className="text-mut">In / Out 1M</span>
                        <span className="font-mono text-fg tabular-nums">
                          {selectedModelMeta.slug === "deepseek-v4.1-flash" || selectedModelMeta.slug === "qwen3.8-27b"
                            ? "$0.00 (1M free/day)"
                            : `$${selectedModelMeta.inputPer1M.toFixed(2)} / $${selectedModelMeta.outputPer1M.toFixed(2)}`}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 text-center">
                      <Link href="/models" className="inline-flex items-center gap-1 text-[11px] font-mono text-accent hover:underline whitespace-nowrap">
                        Browse directory ({catalogModels.length} curated) →
                      </Link>
                    </div>
                  </div>

                  {/* API Key Box */}
                  <div className="rounded-lg border border-line bg-ink2/40 p-2.5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <label htmlFor="playground-key" className="text-[11px] font-semibold text-fg">
                        API Key
                      </label>
                      <span
                        className={cx(
                          "inline-flex items-center gap-1 font-mono text-[9.5px]",
                          hasOwnApiKey ? "text-good font-medium" : "text-warn"
                        )}
                      >
                        ●{" "}
                        {hasOwnApiKey
                          ? "Connected & Saved"
                          : isAuthenticated
                            ? "Not Set"
                            : "Sign in or paste key"}
                      </span>
                    </div>

                    <div className="relative mt-1.5">
                      <input
                        id="playground-key"
                        type={showKey ? "text" : "password"}
                        value={apiKey}
                        onChange={(e) => persistKey(e.target.value)}
                        placeholder="pro_sk_live_…"
                        autoComplete="off"
                        spellCheck={false}
                        className="h-7 w-full rounded-md border border-line bg-ink2 px-2.5 pr-14 font-mono text-[10.5px] text-fg placeholder:text-mut2 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                      />
                      <div className="absolute right-1.5 top-1 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (apiKey.trim()) {
                              navigator.clipboard.writeText(apiKey.trim());
                              toast.push("Copied API key to clipboard", "success");
                            }
                          }}
                          className="text-mut hover:text-fg p-0.5 cursor-pointer"
                          title="Copy API key"
                          aria-label="Copy API key"
                        >
                          <Copy className="size-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowKey(!showKey)}
                          className="text-mut hover:text-fg p-0.5 cursor-pointer"
                          title={showKey ? "Hide key" : "Show key"}
                          aria-label="Toggle password visibility"
                        >
                          {showKey ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                        </button>
                      </div>
                    </div>

                    <p className="mt-1 text-[9.5px] leading-relaxed text-mut2">
                      Stored in this browser only. Never deleted automatically.
                    </p>

                    <div className="mt-2">
                      <Link
                        href="/dashboard/keys"
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-line bg-panel2 py-1 text-[10px] font-medium text-fg hover:bg-panel transition-colors"
                      >
                        <KeyRound className="size-2.5" />
                        <span>Manage Keys</span>
                      </Link>
                    </div>
                  </div>
                </>
              )}

              {/* TAB 2: TELEMETRY */}
              {activeTab === "telemetry" && (
                <div className="rounded-lg border border-line bg-ink2/40 p-2.5 shadow-sm">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-mut">
                    Telemetry
                  </h3>

                  {usage ? (
                    <dl className="mt-2 space-y-1 text-[10.5px]">
                      {usage.ttftMs != null && (
                        <div className="flex items-center justify-between border-b border-line pb-1">
                          <dt className="text-mut">Latency (TTFT)</dt>
                          <dd className="font-mono text-accent">{usage.ttftMs} ms</dd>
                        </div>
                      )}
                      {usage.totalTokens != null && (
                        <div className="flex items-center justify-between">
                          <dt className="text-mut">Total Tokens</dt>
                          <dd className="font-mono font-medium">{usage.totalTokens.toLocaleString()}</dd>
                        </div>
                      )}
                      {usage.promptTokens != null && (
                        <div className="flex items-center justify-between">
                          <dt className="text-mut">Prompt</dt>
                          <dd className="font-mono text-mut2">{usage.promptTokens.toLocaleString()}</dd>
                        </div>
                      )}
                      {usage.completionTokens != null && (
                        <div className="flex items-center justify-between">
                          <dt className="text-mut">Completion</dt>
                          <dd className="font-mono text-mut2">{usage.completionTokens.toLocaleString()}</dd>
                        </div>
                      )}
                      {usage.costPaise != null && (
                        <div className="flex items-center justify-between border-t border-line pt-1">
                          <dt className="text-mut">Est. Cost</dt>
                          <dd className="font-mono text-good">{formatINR(usage.costPaise)}</dd>
                        </div>
                      )}
                      {usage.requestId && (
                        <div className="border-t border-line pt-1">
                          <dt className="text-mut text-[9.5px]">Request ID</dt>
                          <dd className="mt-0.5 truncate font-mono text-[9px] text-mut2" title={usage.requestId}>
                            {usage.requestId}
                          </dd>
                        </div>
                      )}
                    </dl>
                  ) : (
                    <div className="mt-2.5 text-center text-[10.5px] text-mut2">
                      Send a message to view TTFT and token usage.
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: CURL */}
              {activeTab === "curl" && (
                <div className="rounded-lg border border-line bg-ink2/40 p-2.5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-mut">
                      cURL
                    </h3>
                    <button
                      onClick={async () => {
                        await navigator.clipboard.writeText(curlSnippet);
                        toast.push("Copied cURL command", "success");
                      }}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9.5px] text-accent hover:bg-accent/10 transition-colors"
                    >
                      <Copy className="size-2.5" />
                      Copy
                    </button>
                  </div>

                  <pre className="mt-1.5 overflow-x-auto rounded-md border border-line bg-ink2 p-2 font-mono text-[9.5px] leading-relaxed text-mut">
                    <code>{curlSnippet}</code>
                  </pre>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      <Modal
        open={mobilePanelOpen}
        onClose={() => setMobilePanelOpen(false)}
        title="API Key & Model Settings"
      >
        <div className="space-y-4">
          <div className="flex rounded-lg border border-line bg-panel2/60 p-1">
            {(["model", "telemetry", "curl"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={cx(
                  "flex-1 cursor-pointer rounded-md py-1.5 text-center text-xs font-medium capitalize transition-colors",
                  activeTab === tab ? "bg-accent text-accent-ink font-semibold" : "text-mut hover:text-fg"
                )}
              >
                {tab === "model" ? "API Key & Model" : tab === "curl" ? "cURL" : "Telemetry"}
              </button>
            ))}
          </div>

          {activeTab === "model" && (
            <div className="space-y-3">
              <div className="rounded-lg border border-line bg-ink2/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="mobile-playground-key" className="text-xs font-semibold text-fg">
                    ProRouter API Key
                  </label>
                  <span
                    className={cx(
                      "inline-flex items-center gap-1 font-mono text-[10px]",
                      hasOwnApiKey ? "text-good font-medium" : "text-warn"
                    )}
                  >
                    ●{" "}
                    {hasOwnApiKey
                      ? "Connected & Saved"
                      : isAuthenticated
                        ? "Not Set"
                        : "Sign in or paste key"}
                  </span>
                </div>

                <div className="relative mt-2">
                  <input
                    id="mobile-playground-key"
                    type={showKey ? "text" : "password"}
                    value={apiKey}
                    onChange={(e) => persistKey(e.target.value)}
                    placeholder="pro_sk_live_…"
                    autoComplete="off"
                    spellCheck={false}
                    className="h-10 w-full rounded-lg border border-line bg-ink2 px-3 pr-16 font-mono text-xs text-fg placeholder:text-mut2 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                  <div className="absolute right-2 top-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (hasOwnApiKey) {
                          navigator.clipboard.writeText(apiKey.trim());
                          toast.push("Copied API key to clipboard", "success");
                        }
                      }}
                      className="text-mut hover:text-fg p-1 cursor-pointer"
                      aria-label="Copy API key"
                    >
                      <Copy className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowKey(!showKey)}
                      className="text-mut hover:text-fg p-1 cursor-pointer"
                      aria-label="Toggle API key visibility"
                    >
                      {showKey ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    </button>
                  </div>
                </div>

                <p className="mt-1.5 text-[11px] leading-relaxed text-mut2">
                  Stored locally in your browser only. Paste a key from your dashboard to track usage and unlock paid models.
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {hasOwnApiKey && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        persistKey("");
                        toast.push("Cleared API key from this browser", "success");
                      }}
                    >
                      Clear Key
                    </Button>
                  )}
                  <Link
                    href={isAuthenticated ? "/dashboard/keys" : "/login?next=/dashboard/keys"}
                    onClick={() => setMobilePanelOpen(false)}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-accent-ink hover:bg-accent2 transition-colors"
                  >
                    <KeyRound className="size-3.5" />
                    <span>{isAuthenticated ? "Manage / Create Key" : "Sign in to Get Key"}</span>
                  </Link>
                </div>
              </div>

              <div className="rounded-lg border border-line bg-ink2/40 p-3 text-xs">
                <div className="font-semibold text-fg">{selectedModelMeta.name}</div>
                <div className="mt-0.5 font-mono text-[11px] text-accent">{selectedModelMeta.slug}</div>
                <div className="mt-1.5 text-[11px] text-mut">{selectedModelMeta.description}</div>
              </div>
            </div>
          )}

          {activeTab === "telemetry" && (
            <div className="rounded-lg border border-line bg-ink2/40 p-3 text-xs">
              {usage ? (
                <dl className="space-y-1.5">
                  {usage.ttftMs != null && (
                    <div className="flex items-center justify-between border-b border-line pb-1">
                      <dt className="text-mut">Latency (TTFT)</dt>
                      <dd className="font-mono text-accent">{usage.ttftMs} ms</dd>
                    </div>
                  )}
                  {usage.totalTokens != null && (
                    <div className="flex items-center justify-between">
                      <dt className="text-mut">Total Tokens</dt>
                      <dd className="font-mono font-medium">{usage.totalTokens.toLocaleString()}</dd>
                    </div>
                  )}
                  {usage.costPaise != null && (
                    <div className="flex items-center justify-between border-t border-line pt-1">
                      <dt className="text-mut">Est. Cost</dt>
                      <dd className="font-mono text-good">{formatINR(usage.costPaise)}</dd>
                    </div>
                  )}
                </dl>
              ) : (
                <div className="py-3 text-center text-mut2">
                  Send a message to view TTFT and token usage.
                </div>
              )}
            </div>
          )}

          {activeTab === "curl" && (
            <div className="rounded-lg border border-line bg-ink2/40 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-fg">cURL Snippet</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(curlSnippet);
                    toast.push("Copied cURL snippet", "success");
                  }}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-line bg-panel2 px-2 text-[11px] font-medium text-fg hover:bg-panel transition-colors"
                >
                  <Copy className="size-3" />
                  <span>Copy</span>
                </button>
              </div>
              <pre className="max-h-48 overflow-auto rounded-md border border-line bg-ink p-2.5 font-mono text-[10.5px] leading-relaxed text-fg">
                {curlSnippet}
              </pre>
            </div>
          )}

          <div className="flex justify-end">
            <Button size="sm" variant="secondary" onClick={() => setMobilePanelOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        title="Free Playground Limit Reached"
      >
        <div className="space-y-4 text-xs leading-relaxed text-mut">
          <p>
            You&apos;ve used all <strong className="text-fg">{FREE_LIMIT}</strong> guest playground requests on paid models.
            You can continue using <strong className="text-fg">DeepSeek V4.1 Flash</strong> and <strong className="text-fg">Qwen3.8-27B</strong> with 1M free tokens daily, or unlock the full catalog:
          </p>
          <ul className="list-disc pl-4 space-y-1 text-fg/90">
            <li>Unlock {UNLIMITED_PASS_MODEL_COUNT} curated &amp; Sybil AI models unlimited for 5 days with the ₹100 Launch Pass</li>
            <li>Top up your Pay-As-You-Go wallet starting from ₹1 via UPI or cards</li>
            <li>Subscribe to Text Combo 4 (₹100/mo) or Text Combo 10 (₹300/mo)</li>
            <li>Connect your own ProRouter API key (<code className="font-mono text-accent">pro_sk_live_...</code>) in the sidebar</li>
          </ul>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setShowUpgradeModal(false)}>
              Close
            </Button>
            <Link
              href="/dashboard/wallet"
              className="inline-flex h-8 items-center rounded-lg border border-line2 px-3 text-xs font-medium text-fg hover:border-accent/50"
            >
              Add Wallet Credits
            </Link>
            <Link
              href={userSession?.user?.id ? "/dashboard/subscriptions?plan=unlimited-5day-100" : `/signup?next=${encodeURIComponent("/dashboard/subscriptions?plan=unlimited-5day-100")}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:bg-accent2"
            >
              <Unlock className="size-3" />
              Unlock All 5 Days · ₹100
            </Link>
          </div>
        </div>
      </Modal>
    </div>
  );
}
