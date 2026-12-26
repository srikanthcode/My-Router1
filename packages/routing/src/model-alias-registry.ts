import { SYBIL_RAW_MODELS, toSybilSlug } from "@pro/shared";
import { VERIFIED_BACKEND_MODELS } from "./backend-registry.js";
import type { BackendModel } from "./types.js";

export type CuratedCategory =
  | "coding"
  | "text"
  | "reasoning"
  | "fast"
  | "vision"
  | "long_context";

export interface CuratedModelPricing {
  inr: {
    prompt: number;
    completion: number;
    cachedPrompt?: number;
  };
  usd: {
    prompt: number;
    completion: number;
    cachedPrompt?: number;
  };
  freeDailyTokens: number;
}

export interface CuratedModelEntry {
  slug: string;
  name: string;
  displayName: string;
  family: string;
  category: CuratedCategory;
  categoryLabel: string;
  description: string;
  contextWindow: number;
  maxOutputTokens: number;
  backendTarget: string;
  fallbackChain: string[];
  isFree: boolean;
  freeDailyTokens: number;
  aliases: string[];
  recommendedForAgents: boolean;
  supportsNativeTools: boolean;
  supportsStreamingTools: boolean;
  supportsVision: boolean;
  supportsReasoning: boolean;
  pricing: CuratedModelPricing;
}

export const CURATED_MODELS: CuratedModelEntry[] = [
  {
    slug: "prorouter/atlas-chat",
    name: "ProRouter Atlas Chat",
    displayName: "ProRouter Atlas Chat",
    family: "ProRouter",
    category: "text",
    categoryLabel: "Text & Chat",
    description:
      "Everyday conversational assistant for Q&A, drafting, summaries, and structured workflows.",
    contextWindow: 32768,
    maxOutputTokens: 8192,
    backendTarget: "ovh-kepler/Qwen3.8-27B",
    fallbackChain: [
      "ovh-kepler/Qwen3.8-27B",
      "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
      "freeaicom/auto-chat-free",
      "sandbase/google/gemini-4-carbon",
    ],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["atlas-chat", "pro-router-atlas-chat"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: false,
    pricing: {
      inr: { prompt: 800, completion: 1600 },
      usd: { prompt: 10, completion: 20 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "prorouter/axiom-reasoner",
    name: "ProRouter Axiom Reasoner",
    displayName: "ProRouter Axiom Reasoner",
    family: "ProRouter",
    category: "reasoning",
    categoryLabel: "Reasoning",
    description:
      "Step-by-step analytical reasoning model for logic chains, trade-off analysis, and planning.",
    contextWindow: 262144,
    maxOutputTokens: 32768,
    backendTarget: "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
    fallbackChain: [
      "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
      "ovh-kepler/Qwen3.5-397B-A17B",
      "freeaicom/auto-reasoning-free",
      "freeaicom/nemotron-3.5-lightning-free",
      "sandbase/google/gemini-4-carbon",
    ],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["axiom-reasoner", "pro-router-axiom-reasoner"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1200, completion: 2400 },
      usd: { prompt: 15, completion: 30 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "prorouter/forge-coder",
    name: "ProRouter Forge Coder",
    displayName: "ProRouter Forge Coder",
    family: "ProRouter",
    category: "coding",
    categoryLabel: "Coding & Agentic",
    description:
      "Developer assistant for generating clean snippets, functions, SQL, and boilerplate code.",
    contextWindow: 32768,
    maxOutputTokens: 16384,
    backendTarget: "ovh-kepler/Qwen3.8-27B",
    fallbackChain: [
      "ovh-kepler/Qwen3.8-27B",
      "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
      "freeaicom/auto-chat-free",
      "sandbase/google/gemini-4-carbon",
    ],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["forge-coder", "pro-router-forge-coder"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: false,
    pricing: {
      inr: { prompt: 1000, completion: 2000 },
      usd: { prompt: 12, completion: 25 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "prorouter/bolt-flash",
    name: "ProRouter Bolt Flash",
    displayName: "ProRouter Bolt Flash",
    family: "ProRouter",
    category: "fast",
    categoryLabel: "Fast",
    description:
      "Low-latency lightweight model for quick replies, classification, and instant formatting.",
    contextWindow: 32768,
    maxOutputTokens: 8192,
    backendTarget: "ovh-kepler/Qwen3.8-27B",
    fallbackChain: [
      "ovh-kepler/Qwen3.8-27B",
      "100milionseek/deepseek-v4.1-flash-free",
      "freeaicom/auto-chat-free",
      "sandbase/google/gemini-4-carbon",
    ],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["bolt-flash", "pro-router-bolt-flash"],
    recommendedForAgents: false,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: false,
    pricing: {
      inr: { prompt: 500, completion: 1000 },
      usd: { prompt: 6, completion: 12 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "prorouter/euclid-math",
    name: "ProRouter Euclid Math",
    displayName: "ProRouter Euclid Math",
    family: "ProRouter",
    category: "reasoning",
    categoryLabel: "Reasoning",
    description:
      "Structured mathematical problem solver for equations, proofs, algorithms, and quantitative logic.",
    contextWindow: 40960,
    maxOutputTokens: 16384,
    backendTarget: "ovh-kepler/Qwen3.5-397B-A17B",
    fallbackChain: [
      "ovh-kepler/Qwen3.5-397B-A17B",
      "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
      "freeaicom/auto-reasoning-free",
      "sandbase/google/gemini-4-carbon",
    ],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["euclid-math", "pro-router-euclid-math"],
    recommendedForAgents: false,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1200, completion: 2400 },
      usd: { prompt: 15, completion: 30 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "prorouter/quill-prose",
    name: "ProRouter Quill Prose",
    displayName: "ProRouter Quill Prose",
    family: "ProRouter",
    category: "text",
    categoryLabel: "Text & Chat",
    description:
      "Long-context writing assistant for blog posts, emails, UX copy, and structured articles.",
    contextWindow: 131072,
    maxOutputTokens: 16384,
    backendTarget: "ovh-kepler/Qwen3.8-27B",
    fallbackChain: [
      "ovh-kepler/Qwen3.8-27B",
      "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
      "freeaicom/auto-chat-free",
      "sandbase/google/gemini-4-carbon",
    ],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["quill-prose", "pro-router-quill-prose"],
    recommendedForAgents: false,
    supportsNativeTools: false,
    supportsStreamingTools: false,
    supportsVision: false,
    supportsReasoning: false,
    pricing: {
      inr: { prompt: 900, completion: 1800 },
      usd: { prompt: 11, completion: 22 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "prorouter/beacon-research",
    name: "ProRouter Beacon Research",
    displayName: "ProRouter Beacon Research",
    family: "ProRouter",
    category: "long_context",
    categoryLabel: "Long Context",
    description:
      "Long-document synthesis and structured extraction model for reports and multi-turn research.",
    contextWindow: 131072,
    maxOutputTokens: 32768,
    backendTarget: "ovh-kepler/Qwen3.5-397B-A17B",
    fallbackChain: [
      "ovh-kepler/Qwen3.5-397B-A17B",
      "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
      "freeaicom/auto-reasoning-free",
      "sandbase/google/gemini-4-carbon",
    ],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["beacon-research", "pro-router-beacon-research"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1500, completion: 3000 },
      usd: { prompt: 18, completion: 36 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "prorouter/sentinel-code",
    name: "ProRouter Sentinel Code",
    displayName: "ProRouter Sentinel Code",
    family: "ProRouter",
    category: "coding",
    categoryLabel: "Coding & Agentic",
    description:
      "Deep code review, stack-trace debugging, and repository-level refactoring assistant.",
    contextWindow: 32768,
    maxOutputTokens: 16384,
    backendTarget: "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
    fallbackChain: [
      "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
      "ovh-kepler/Qwen3.5-397B-A17B",
      "freeaicom/auto-reasoning-free",
      "freeaicom/nemotron-3.5-lightning-free",
      "sandbase/google/gemini-4-carbon",
    ],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["sentinel-code", "pro-router-sentinel-code"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1400, completion: 2800 },
      usd: { prompt: 17, completion: 34 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "prorouter/polyglot",
    name: "ProRouter Polyglot",
    displayName: "ProRouter Polyglot",
    family: "ProRouter",
    category: "vision",
    categoryLabel: "Vision",
    description:
      "Natural multilingual chat and accurate translation across Tamil, English, Tanglish, and global languages.",
    contextWindow: 262144,
    maxOutputTokens: 16384,
    backendTarget: "ovh-kepler/Qwen3.8-27B",
    fallbackChain: [
      "ovh-kepler/Qwen3.8-27B",
      "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
      "freeaicom/auto-chat-free",
      "sandbase/google/gemini-4-carbon",
    ],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["polyglot", "pro-router-polyglot"],
    recommendedForAgents: false,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: false,
    pricing: {
      inr: { prompt: 1100, completion: 2200 },
      usd: { prompt: 14, completion: 28 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "prorouter/sovereign",
    name: "ProRouter Sovereign",
    displayName: "ProRouter Sovereign",
    family: "ProRouter",
    category: "vision",
    categoryLabel: "Vision",
    description:
      "Flagship multi-capability ProRouter model balancing reasoning, coding, vision, and long context.",
    contextWindow: 262144,
    maxOutputTokens: 32768,
    backendTarget: "ovh-kepler/Qwen3.5-397B-A17B",
    fallbackChain: [
      "ovh-kepler/Qwen3.5-397B-A17B",
      "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
      "freeaicom/auto-reasoning-free",
      "sandbase/google/gemini-4-carbon",
    ],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["sovereign", "pro-router-sovereign"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1800, completion: 3600 },
      usd: { prompt: 22, completion: 44 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "deepseek-v4.1-flash-1214-free",
    name: "deepseek-v4.1-flash-1214-free",
    displayName: "deepseek-v4.1-flash-1214-free",
    family: "DeepSeek",
    category: "coding",
    categoryLabel: "Coding & Agentic",
    description:
      "Fast text, coding, reasoning, and tool-calling model with a 262.1K context window and 1,000,000 daily free tokens.",
    contextWindow: 262144,
    maxOutputTokens: 65536,
    backendTarget: "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
    fallbackChain: [
      "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
      "sandbase/deepseek/deepseek-v4.1-flash-1214:free",
      "packet/deepseek-ai-deepseek-v4-1-flash-1214",
      "100milionseek/deepseek-v4.1-flash-free",
      "inferbase/deepseek-v4-1-flash",
      "inferbase/deepseek-v4-1-flash:fp8",
      "inferbase/deepseek-v4-1-flash-1017",
      "cantrustai/deepseek/deepseek-v4.1-flash",
      "ovh-kepler/DeepSeek-V4.1-Flash-1017",
      "ovh-kepler/Qwen3.8-27B",
      "ovh-kepler/Qwen3.5-397B-A17B",
    ],
    isFree: true,
    freeDailyTokens: 1_000_000,
    aliases: [
      "deepseek/deepseek-v4.1-flash-1214-free",
      "deepseek/deepseek-v4.1-flash-1214:free",
      "deepseek-ai-deepseek-v4-1-flash-1214",
      "prorouter/deepseek-v4.1-flash-1214-free",
      "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
      "packet/deepseek-ai-deepseek-v4-1-flash-1214",
      "sandbase/deepseek/deepseek-v4.1-flash-1214:free",
    ],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1761, completion: 3521, cachedPrompt: 880 },
      usd: { prompt: 0.21, completion: 0.41, cachedPrompt: 0.1 },
      freeDailyTokens: 1_000_000,
    },
  },
  {
    slug: "deepseek-v4.1-flash",
    name: "DeepSeek V4.1 Flash",
    displayName: "DeepSeek V4.1 Flash",
    family: "DeepSeek",
    category: "coding",
    categoryLabel: "Coding & Agentic",
    description:
      "Coding-focused DeepSeek V4.1 Flash snapshot with native tool calling, reasoning, and a 262K context window.",
    contextWindow: 262144,
    maxOutputTokens: 128000,
    backendTarget: "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
    fallbackChain: [
      "tokenrouter/deepseek/deepseek-v4.1-flash-1214-free",
      "sandbase/deepseek/deepseek-v4.1-flash:free",
      "packet/deepseek-ai-deepseek-v4-1-flash-1214",
      "100milionseek/deepseek-v4.1-flash-free",
      "inferbase/deepseek-v4-1-flash",
      "inferbase/deepseek-v4-1-flash:fp8",
      "inferbase/deepseek-v4-1-flash-1017",
      "cantrustai/deepseek/deepseek-v4.1-flash",
      "ovh-kepler/DeepSeek-V4.1-Flash-1017",
      "blockrun/nvidia/nemotron-3.5-lightning",
      "ovh-kepler/Qwen3.8-27B",
      "ovh-kepler/Qwen3.5-397B-A17B",
      "blockrun/nvidia/nemotron-3-ultra-550b",
    ],
    isFree: true,
    freeDailyTokens: 1_000_000,
    aliases: [
      "deepseek-v4.1-flash-1017",
      "deepseek-ai/deepseek-v4.1-flash-1017",
      "deepseek-ai/deepseek-v4.1-flash",
      "deepseek/deepseek-v4.1-flash:free",
      "prorouter/deepseek-v4.1-flash",
      "ovh-kepler/DeepSeek-V4.1-Flash-1017",
      "sandbase/deepseek/deepseek-v4.1-flash:free",
    ],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1761, completion: 3521, cachedPrompt: 880 },
      usd: { prompt: 0.21, completion: 0.41, cachedPrompt: 0.1 },
      freeDailyTokens: 1_000_000,
    },
  },
  {
    slug: "claude-3.5-sonnet",
    name: "Claude 3.5 Sonnet",
    displayName: "Claude 3.5 Sonnet",
    family: "Anthropic",
    category: "coding",
    categoryLabel: "Coding & Agentic",
    description:
      "Anthropic Claude 3.5 Sonnet with native tool calling, vision, and a 200K context window.",
    contextWindow: 200000,
    maxOutputTokens: 64000,
    backendTarget: "openrouter/anthropic/claude-3.5-sonnet",
    fallbackChain: ["openrouter/anthropic/claude-3.5-sonnet"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: [
      "anthropic/claude-3.5-sonnet",
      "openrouter/anthropic/claude-3.5-sonnet",
    ],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 25500, completion: 127500, cachedPrompt: 12750 },
      usd: { prompt: 3, completion: 15, cachedPrompt: 1.5 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "gpt-4.1",
    name: "GPT-4.1",
    displayName: "GPT-4.1",
    family: "OpenAI",
    category: "coding",
    categoryLabel: "Coding & Agentic",
    description:
      "OpenAI GPT-4.1 with native tool calling, vision, and a 128K context window.",
    contextWindow: 128000,
    maxOutputTokens: 16384,
    backendTarget: "openai/gpt-4.1",
    fallbackChain: ["openai/gpt-4.1", "openrouter/openai/gpt-4.1"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["openai/gpt-4.1", "openrouter/openai/gpt-4.1"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 21250, completion: 85000, cachedPrompt: 10625 },
      usd: { prompt: 2.5, completion: 10, cachedPrompt: 1.25 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "gpt-4o",
    name: "GPT-4o",
    displayName: "GPT-4o",
    family: "OpenAI",
    category: "text",
    categoryLabel: "General Text",
    description:
      "OpenAI GPT-4o with native tool calling, vision, and a 128K context window.",
    contextWindow: 128000,
    maxOutputTokens: 16384,
    backendTarget: "openai/gpt-4o",
    fallbackChain: ["openai/gpt-4o", "openrouter/openai/gpt-4o"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["openai/gpt-4o", "openrouter/openai/gpt-4o"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 21250, completion: 85000, cachedPrompt: 10625 },
      usd: { prompt: 2.5, completion: 10, cachedPrompt: 1.25 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "gemini-2.0-flash-001",
    name: "Gemini 2.0 Flash",
    displayName: "Gemini 2.0 Flash 001",
    family: "Google",
    category: "text",
    categoryLabel: "General Text",
    description:
      "Google Gemini 2.0 Flash 001 with native tool calling, vision, and a 1M context window.",
    contextWindow: 1000000,
    maxOutputTokens: 64000,
    backendTarget: "openrouter/google/gemini-2.0-flash-001",
    fallbackChain: ["openrouter/google/gemini-2.0-flash-001"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: [
      "google/gemini-2.0-flash-001",
      "openrouter/google/gemini-2.0-flash-001",
    ],
    recommendedForAgents: false,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1020, completion: 4080, cachedPrompt: 510 },
      usd: { prompt: 0.12, completion: 0.48, cachedPrompt: 0.06 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "grok-2-1212",
    name: "Grok 2",
    displayName: "Grok 2 (1212)",
    family: "xAI",
    category: "text",
    categoryLabel: "General Text",
    description:
      "xAI Grok 2 1212 snapshot with native tool calling, vision, and a 131K context window.",
    contextWindow: 131072,
    maxOutputTokens: 64000,
    backendTarget: "openrouter/x-ai/grok-2-1212",
    fallbackChain: ["openrouter/x-ai/grok-2-1212"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["x-ai/grok-2-1212", "openrouter/x-ai/grok-2-1212"],
    recommendedForAgents: false,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 17000, completion: 85000, cachedPrompt: 8500 },
      usd: { prompt: 2, completion: 10, cachedPrompt: 1 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "mistral-large-2411",
    name: "Mistral Large 2411",
    displayName: "Mistral Large 2411",
    family: "Mistral",
    category: "text",
    categoryLabel: "General Text",
    description:
      "Mistral Large 2411 with native tool calling, vision, and a 128K context window.",
    contextWindow: 128000,
    maxOutputTokens: 64000,
    backendTarget: "openrouter/mistralai/mistral-large-2411",
    fallbackChain: ["openrouter/mistralai/mistral-large-2411"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: [
      "mistralai/mistral-large-2411",
      "openrouter/mistralai/mistral-large-2411",
    ],
    recommendedForAgents: false,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 17000, completion: 51000, cachedPrompt: 8500 },
      usd: { prompt: 2, completion: 6, cachedPrompt: 1 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "claude-3-opus",
    name: "Claude 3 Opus",
    displayName: "Claude 3 Opus",
    family: "Anthropic",
    category: "reasoning",
    categoryLabel: "Deep Reasoning",
    description:
      "Anthropic Claude 3 Opus with native tool calling, vision, and a 200K context window.",
    contextWindow: 200000,
    maxOutputTokens: 64000,
    backendTarget: "openrouter/anthropic/claude-3-opus",
    fallbackChain: ["openrouter/anthropic/claude-3-opus"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: [
      "anthropic/claude-3-opus",
      "openrouter/anthropic/claude-3-opus",
    ],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 127500, completion: 637500, cachedPrompt: 63750 },
      usd: { prompt: 15, completion: 75, cachedPrompt: 7.5 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "nemotron-3-ultra-550b-a55b",
    name: "Nemotron 3 Ultra 550B A55B",
    displayName: "Nemotron 3 Ultra 550B A55B",
    family: "NVIDIA",
    category: "reasoning",
    categoryLabel: "Deep Reasoning",
    description:
      "NVIDIA Nemotron 3 Ultra 550B A55B with native tool calling, reasoning, and a 1M context window.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "requesty/nemotron-3-ultra-550b-a55b",
    fallbackChain: [
      "requesty/nemotron-3-ultra-550b-a55b",
      "openrouter/nemotron-3-ultra-550b-a55b",
    ],
    isFree: false,
    freeDailyTokens: 0,
    aliases: [
      "nvidia/nemotron-3-ultra-550b-a55b",
      "requesty/nemotron-3-ultra-550b-a55b",
      "openrouter/nemotron-3-ultra-550b-a55b",
    ],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 5950, completion: 17850, cachedPrompt: 2975 },
      usd: { prompt: 0.7, completion: 2.1, cachedPrompt: 0.35 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "leanstral-1-5",
    name: "Leanstral 1.5",
    displayName: "Leanstral 1.5",
    family: "Mistral",
    category: "reasoning",
    categoryLabel: "Deep Reasoning",
    description:
      "Mistral Leanstral 1.5 with reasoning, native tool calling, and a 262K context window.",
    contextWindow: 262144,
    maxOutputTokens: 32768,
    backendTarget: "requesty/leanstral-1-5",
    fallbackChain: ["requesty/leanstral-1-5"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["mistral/leanstral-1-5", "requesty/leanstral-1-5"],
    recommendedForAgents: false,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1020, completion: 3060, cachedPrompt: 510 },
      usd: { prompt: 0.12, completion: 0.36, cachedPrompt: 0.06 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "gpt-oss-120b",
    name: "GPT-OSS 120B",
    displayName: "GPT-OSS 120B",
    family: "OpenAI",
    category: "reasoning",
    categoryLabel: "Deep Reasoning",
    description:
      "OpenAI GPT-OSS 120B on Groq LPU with native tool calling, reasoning, and a 131K context window.",
    contextWindow: 131072,
    maxOutputTokens: 32768,
    backendTarget: "groq/gpt-oss-120b",
    fallbackChain: ["groq/gpt-oss-120b", "ovh-kepler/gpt-oss-120b"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["openai/gpt-oss-120b", "groq/gpt-oss-120b", "ovh-kepler/gpt-oss-120b"],
    recommendedForAgents: false,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 2550, completion: 10200, cachedPrompt: 1275 },
      usd: { prompt: 0.3, completion: 1.2, cachedPrompt: 0.15 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "qwen3.8-27b",
    name: "Qwen 3.8 27B",
    displayName: "Qwen 3.8 27B",
    family: "Alibaba",
    category: "fast",
    categoryLabel: "Fast & Efficient",
    description:
      "Qwen 3.8 27B on Groq LPU with native tool calling, reasoning, and a 131K context window.",
    contextWindow: 131072,
    maxOutputTokens: 64000,
    backendTarget: "groq/qwen3.8-27b",
    fallbackChain: ["groq/qwen3.8-27b", "ovh-kepler/Qwen3.8-27B"],
    isFree: true,
    freeDailyTokens: 1_000_000,
    aliases: ["qwen/qwen3.8-27b", "groq/qwen3.8-27b", "ovh-kepler/Qwen3.8-27B"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 2515, completion: 10057, cachedPrompt: 1257 },
      usd: { prompt: 0.3, completion: 1.18, cachedPrompt: 0.15 },
      freeDailyTokens: 1_000_000,
    },
  },
  {
    slug: "qwen2.5-1.5b-instruct",
    name: "Qwen2.5-1.5B-Instruct",
    displayName: "Qwen2.5-1.5B-Instruct",
    family: "Qwen",
    category: "fast",
    categoryLabel: "Fast & Efficient",
    description:
      "Lightweight Qwen2.5 1.5B Instruct model with native tool calling and a 32K context window.",
    contextWindow: 32768,
    maxOutputTokens: 8192,
    backendTarget: "packet/qwen-qwen2-5-1-5b-instruct",
    fallbackChain: [
      "packet/qwen-qwen2-5-1-5b-instruct",
      "ovh-kepler/Qwen3.8-27B",
    ],
    isFree: true,
    freeDailyTokens: 1_000_000,
    aliases: [
      "qwen-qwen2-5-1-5b-instruct",
      "qwen/qwen2.5-1.5b-instruct",
      "packet/qwen-qwen2-5-1-5b-instruct",
    ],
    recommendedForAgents: false,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: false,
    pricing: {
      inr: { prompt: 500, completion: 1500, cachedPrompt: 250 },
      usd: { prompt: 0.06, completion: 0.18, cachedPrompt: 0.03 },
      freeDailyTokens: 1_000_000,
    },
  },
  {
    slug: "gpt-oss-20b",
    name: "GPT-OSS 20B",
    displayName: "GPT-OSS 20B",
    family: "OpenAI",
    category: "fast",
    categoryLabel: "Fast & Efficient",
    description:
      "OpenAI GPT-OSS 20B on Groq LPU with native tool calling, reasoning, and a 131K context window.",
    contextWindow: 131072,
    maxOutputTokens: 16384,
    backendTarget: "groq/gpt-oss-20b",
    fallbackChain: ["groq/gpt-oss-20b", "nabh/gpt-oss-20b"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["openai/gpt-oss-20b", "groq/gpt-oss-20b", "nabh/gpt-oss-20b"],
    recommendedForAgents: false,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 680, completion: 2040, cachedPrompt: 340 },
      usd: { prompt: 0.08, completion: 0.24, cachedPrompt: 0.04 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "ling-3.1-flash",
    name: "Ling 3.1 Flash",
    displayName: "Ling 3.1 Flash",
    family: "Ling",
    category: "fast",
    categoryLabel: "Fast & Efficient",
    description:
      "Ling 3.1 Flash with a 262K context window and low-latency serving through Requesty.",
    contextWindow: 262144,
    maxOutputTokens: 32768,
    backendTarget: "requesty/ling-3.1-flash",
    fallbackChain: ["requesty/ling-3.1-flash"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["novita/ling-3.1-flash", "requesty/ling-3.1-flash"],
    recommendedForAgents: false,
    supportsNativeTools: false,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: false,
    pricing: {
      inr: { prompt: 680, completion: 2040 },
      usd: { prompt: 0.08, completion: 0.24 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "nemotron-3.5-lightning",
    name: "Nemotron 3.5 Lightning",
    displayName: "Nemotron 3.5 Lightning",
    family: "NVIDIA",
    category: "fast",
    categoryLabel: "Fast & Efficient",
    description:
      "NVIDIA Nemotron 3.5 Lightning with native tool calling, reasoning, and a 1M context window.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "openrouter/nemotron-3.5-lightning",
    fallbackChain: [
      "openrouter/nemotron-3.5-lightning",
      "requesty/nemotron-3.5-lightning-30b-a3b",
    ],
    isFree: false,
    freeDailyTokens: 0,
    aliases: [
      "nvidia/nemotron-3.5-lightning",
      "openrouter/nemotron-3.5-lightning",
      "requesty/nemotron-3.5-lightning-30b-a3b",
    ],
    recommendedForAgents: false,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 850, completion: 2550 },
      usd: { prompt: 0.1, completion: 0.3 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "nemotron-3.5-super-vl",
    name: "Nemotron 3.5 Super VL",
    displayName: "Nemotron 3.5 Super VL",
    family: "NVIDIA",
    category: "vision",
    categoryLabel: "Vision & Multimodal",
    description:
      "NVIDIA Nemotron 3.5 Super VL with vision and reasoning, without native tool calling.",
    contextWindow: 128000,
    maxOutputTokens: 64000,
    backendTarget: "openrouter/nemotron-3.5-super-vl",
    fallbackChain: ["openrouter/nemotron-3.5-super-vl"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: [
      "nvidia/nemotron-3.5-super-vl",
      "openrouter/nemotron-3.5-super-vl",
    ],
    recommendedForAgents: false,
    supportsNativeTools: false,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1700, completion: 5100 },
      usd: { prompt: 0.2, completion: 0.6 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "nemotron-3-nano-omni-30b",
    name: "Nemotron 3 Nano Omni 30B",
    displayName: "Nemotron 3 Nano Omni 30B",
    family: "NVIDIA",
    category: "vision",
    categoryLabel: "Vision & Multimodal",
    description:
      "NVIDIA Nemotron 3 Nano Omni 30B reasoning snapshot with vision and native tool calling.",
    contextWindow: 131072,
    maxOutputTokens: 20480,
    backendTarget: "requesty/nemotron-3-nano-omni-30b-a3b-reasoning",
    fallbackChain: [
      "requesty/nemotron-3-nano-omni-30b-a3b-reasoning",
      "openrouter/nemotron-3-nano-omni-30b-a3b-reasoning",
    ],
    isFree: false,
    freeDailyTokens: 0,
    aliases: [
      "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
      "requesty/nemotron-3-nano-omni-30b-a3b-reasoning",
      "openrouter/nemotron-3-nano-omni-30b-a3b-reasoning",
    ],
    recommendedForAgents: false,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1275, completion: 3825, cachedPrompt: 637 },
      usd: { prompt: 0.15, completion: 0.45, cachedPrompt: 0.075 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "gemma-4-31b-it",
    name: "Gemma 4 31B IT",
    displayName: "Gemma 4 31B IT",
    family: "Google",
    category: "long_context",
    categoryLabel: "Long Context",
    description:
      "Google Gemma 4 31B IT with native tool calling, reasoning, and a 262K context window.",
    contextWindow: 262144,
    maxOutputTokens: 8192,
    backendTarget: "requesty/gemma-4-31b-it",
    fallbackChain: ["requesty/gemma-4-31b-it"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["google/gemma-4-31b-it", "requesty/gemma-4-31b-it"],
    recommendedForAgents: false,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1190, completion: 3570 },
      usd: { prompt: 0.14, completion: 0.42 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "allam-2-7b",
    name: "ALLaM 2 7B",
    displayName: "ALLaM 2 7B",
    family: "ALLaM",
    category: "long_context",
    categoryLabel: "Long Context",
    description:
      "ALLaM 2 7B on Groq LPU with multilingual output and a 4K context window.",
    contextWindow: 4096,
    maxOutputTokens: 2048,
    backendTarget: "groq/allam-2-7b",
    fallbackChain: ["groq/allam-2-7b"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["groq/allam-2-7b"],
    recommendedForAgents: false,
    supportsNativeTools: false,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: false,
    pricing: {
      inr: { prompt: 425, completion: 1275 },
      usd: { prompt: 0.05, completion: 0.15 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "kimi-k3.1-pro",
    name: "Kimi K3.1 Pro",
    displayName: "Kimi K3.1 Pro",
    family: "Moonshot",
    category: "long_context",
    categoryLabel: "Long Context & Coding",
    description:
      "Moonshot Kimi K3.1 Pro with 1M context, agentic coding, vision, reasoning, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/moonshotai/kimi-k3.1-pro",
    fallbackChain: ["sandbase/moonshotai/kimi-k3.1-pro"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["moonshotai/kimi-k3.1-pro", "sandbase/moonshotai/kimi-k3.1-pro"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 9600, completion: 28800 },
      usd: { prompt: 1.0, completion: 3.0 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "kimi-k3",
    name: "Kimi K3",
    displayName: "Kimi K3",
    family: "Moonshot",
    category: "long_context",
    categoryLabel: "Long Context",
    description:
      "Moonshot Kimi K3 with 1M context window, reasoning, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/moonshotai/kimi-k3",
    fallbackChain: ["sandbase/moonshotai/kimi-k3"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["moonshotai/kimi-k3", "sandbase/moonshotai/kimi-k3"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 6400, completion: 19200 },
      usd: { prompt: 0.66, completion: 2.0 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "glm-5.4",
    name: "GLM 5.4",
    displayName: "GLM 5.4",
    family: "Z.ai",
    category: "coding",
    categoryLabel: "Coding & Reasoning",
    description:
      "Z.ai GLM 5.4 with 1M context window, agentic coding, reasoning, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/z-ai/glm-5.4",
    fallbackChain: ["sandbase/z-ai/glm-5.4"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["z-ai/glm-5.4", "sandbase/z-ai/glm-5.4"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 6400, completion: 19200 },
      usd: { prompt: 0.66, completion: 2.0 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "glm-5.3",
    name: "GLM 5.3",
    displayName: "GLM 5.3",
    family: "Z.ai",
    category: "long_context",
    categoryLabel: "Long Context",
    description:
      "Z.ai GLM 5.3 with 1M context window, reasoning, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/z-ai/glm-5.3",
    fallbackChain: ["sandbase/z-ai/glm-5.3"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["z-ai/glm-5.3", "sandbase/z-ai/glm-5.3"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 4800, completion: 14400 },
      usd: { prompt: 0.5, completion: 1.5 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "glm-5.3-flash",
    name: "GLM 5.3 Flash",
    displayName: "GLM 5.3 Flash",
    family: "Z.ai",
    category: "fast",
    categoryLabel: "Fast & Efficient",
    description:
      "Z.ai GLM 5.3 Flash with 1M context window, fast inference, reasoning, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 32768,
    backendTarget: "sandbase/z-ai/glm-5.3-flash",
    fallbackChain: ["sandbase/z-ai/glm-5.3-flash"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["z-ai/glm-5.3-flash", "sandbase/z-ai/glm-5.3-flash"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1510, completion: 4530 },
      usd: { prompt: 0.16, completion: 0.47 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "qwen4-max",
    name: "Qwen4 Max",
    displayName: "Qwen4 Max",
    family: "Alibaba",
    category: "reasoning",
    categoryLabel: "Flagship & Vision",
    description:
      "Qwen4 Max with 1M context window, vision, deep reasoning, coding, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/alibaba/qwen4-max",
    fallbackChain: ["sandbase/alibaba/qwen4-max"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["alibaba/qwen4-max", "sandbase/alibaba/qwen4-max"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 8500, completion: 25500 },
      usd: { prompt: 0.88, completion: 2.65 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "qwen4-35b-a3b",
    name: "Qwen4 35B A3B",
    displayName: "Qwen4 35B A3B",
    family: "Alibaba",
    category: "fast",
    categoryLabel: "Fast & Efficient",
    description:
      "Qwen4 35B A3B MoE model with 1M context window, reasoning, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/alibaba/qwen4-35b-a3b",
    fallbackChain: ["sandbase/alibaba/qwen4-35b-a3b"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["alibaba/qwen4-35b-a3b", "sandbase/alibaba/qwen4-35b-a3b"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1500, completion: 4500 },
      usd: { prompt: 0.16, completion: 0.47 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "qwen3.7-plus",
    name: "Qwen 3.7 Plus",
    displayName: "Qwen 3.7 Plus",
    family: "Alibaba",
    category: "long_context",
    categoryLabel: "Long Context",
    description:
      "Qwen 3.7 Plus with 1M context window, reasoning, coding, and tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/alibaba/qwen3.7-plus",
    fallbackChain: ["sandbase/alibaba/qwen3.7-plus"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["alibaba/qwen3.7-plus", "sandbase/alibaba/qwen3.7-plus"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 3200, completion: 9600 },
      usd: { prompt: 0.33, completion: 1.0 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "qwen3.7-flash",
    name: "Qwen 3.7 Flash",
    displayName: "Qwen 3.7 Flash",
    family: "Alibaba",
    category: "fast",
    categoryLabel: "Fast & Multimodal",
    description:
      "Qwen 3.7 Flash with 1M context window, vision, fast inference, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 32768,
    backendTarget: "sandbase/alibaba/qwen3.7-flash",
    fallbackChain: ["sandbase/alibaba/qwen3.7-flash"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["alibaba/qwen3.7-flash", "sandbase/alibaba/qwen3.7-flash"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1200, completion: 3600 },
      usd: { prompt: 0.13, completion: 0.38 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "minimax-m4",
    name: "MiniMax M4",
    displayName: "MiniMax M4",
    family: "MiniMax",
    category: "coding",
    categoryLabel: "Agentic & Vision",
    description:
      "MiniMax M4 with 1M context window, agentic workflows, vision, reasoning, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/minimax/minimax-m4",
    fallbackChain: ["sandbase/minimax/minimax-m4"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["minimax/minimax-m4", "sandbase/minimax/minimax-m4"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 6400, completion: 19200 },
      usd: { prompt: 0.66, completion: 2.0 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "minimax-m3.1-flash",
    name: "MiniMax M3.1 Flash",
    displayName: "MiniMax M3.1 Flash",
    family: "MiniMax",
    category: "fast",
    categoryLabel: "Fast & Efficient",
    description:
      "MiniMax M3.1 Flash with 1M context window, fast inference, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 32768,
    backendTarget: "sandbase/minimax/minimax-m3.1-flash",
    fallbackChain: ["sandbase/minimax/minimax-m3.1-flash"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["minimax/minimax-m3.1-flash", "sandbase/minimax/minimax-m3.1-flash"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 1200, completion: 3600 },
      usd: { prompt: 0.13, completion: 0.38 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "step-5",
    name: "Step 5",
    displayName: "Step 5",
    family: "StepFun",
    category: "vision",
    categoryLabel: "Multimodal & Coding",
    description:
      "StepFun Step 5 with 1M context window, multimodal vision, coding, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/stepfun/step-5",
    fallbackChain: ["sandbase/stepfun/step-5"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["stepfun/step-5", "sandbase/stepfun/step-5"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 5600, completion: 16800 },
      usd: { prompt: 0.58, completion: 1.75 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "gpt-6-luna",
    name: "GPT-6 Luna",
    displayName: "GPT-6 Luna",
    family: "OpenAI",
    category: "reasoning",
    categoryLabel: "Reasoning & Coding",
    description:
      "OpenAI GPT-6 Luna with 1M context window, reasoning, coding, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/openai/gpt-6-luna",
    fallbackChain: ["sandbase/openai/gpt-6-luna"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["openai/gpt-6-luna", "sandbase/openai/gpt-6-luna"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: false,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 12580, completion: 50320 },
      usd: { prompt: 1.3, completion: 5.2 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "gpt-6.2-sol",
    name: "GPT-6.2 Sol",
    displayName: "GPT-6.2 Sol",
    family: "OpenAI",
    category: "reasoning",
    categoryLabel: "Frontier Reasoning",
    description:
      "OpenAI GPT-6.2 Sol with 1M context window, deep reasoning, vision, coding, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/openai/gpt-6.2-sol",
    fallbackChain: ["sandbase/openai/gpt-6.2-sol"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["openai/gpt-6.2-sol", "sandbase/openai/gpt-6.2-sol"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 16000, completion: 64000 },
      usd: { prompt: 1.65, completion: 6.6 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "claude-sonnet-5.5",
    name: "Claude Sonnet 5.5",
    displayName: "Claude Sonnet 5.5",
    family: "Anthropic",
    category: "coding",
    categoryLabel: "Coding & Agentic",
    description:
      "Anthropic Claude Sonnet 5.5 with 1M context window, agentic coding, vision, and native tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/anthropic/claude-sonnet-5.5",
    fallbackChain: ["sandbase/anthropic/claude-sonnet-5.5"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["anthropic/claude-sonnet-5.5", "sandbase/anthropic/claude-sonnet-5.5"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 14000, completion: 70000 },
      usd: { prompt: 1.45, completion: 7.25 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "claude-opus-5.5",
    name: "Claude Opus 5.5",
    displayName: "Claude Opus 5.5",
    family: "Anthropic",
    category: "coding",
    categoryLabel: "Frontier Agentic",
    description:
      "Anthropic Claude Opus 5.5 with 1M context window, frontier coding, deep reasoning, and vision.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/anthropic/claude-opus-5.5",
    fallbackChain: ["sandbase/anthropic/claude-opus-5.5"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["anthropic/claude-opus-5.5", "sandbase/anthropic/claude-opus-5.5"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 24000, completion: 120000 },
      usd: { prompt: 2.5, completion: 12.5 },
      freeDailyTokens: 0,
    },
  },
  {
    slug: "gemini-4-carbon",
    name: "Gemini 4 Carbon",
    displayName: "Gemini 4 Carbon",
    family: "Google",
    category: "vision",
    categoryLabel: "Multimodal & Coding",
    description:
      "Google Gemini 4 Carbon with 1M context window, multimodal vision, coding, reasoning, and tool calling.",
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    backendTarget: "sandbase/google/gemini-4-carbon",
    fallbackChain: ["sandbase/google/gemini-4-carbon"],
    isFree: false,
    freeDailyTokens: 0,
    aliases: ["google/gemini-4-carbon", "sandbase/google/gemini-4-carbon"],
    recommendedForAgents: true,
    supportsNativeTools: true,
    supportsStreamingTools: true,
    supportsVision: true,
    supportsReasoning: true,
    pricing: {
      inr: { prompt: 8500, completion: 25500 },
      usd: { prompt: 0.88, completion: 2.65 },
      freeDailyTokens: 0,
    },
  },
];

function appendVerifiedSybilCuratedModels(): void {
  const existingIds = new Set<string>();
  for (const m of CURATED_MODELS) {
    existingIds.add(m.slug.toLowerCase());
    for (const a of m.aliases) existingIds.add(a.toLowerCase());
  }

  for (const [upstreamId, displayName, family, ctx, tags] of SYBIL_RAW_MODELS) {
    const slug = toSybilSlug(upstreamId);
    const backendId = `sybil/${upstreamId}`;
    if (!VERIFIED_BACKEND_MODELS[backendId] || existingIds.has(slug)) continue;
    existingIds.add(slug);

    const aliases: string[] = [];
    for (const cand of [upstreamId, backendId]) {
      const norm = cand.toLowerCase();
      if (!existingIds.has(norm)) {
        existingIds.add(norm);
        aliases.push(cand);
      }
    }

    CURATED_MODELS.push({
      slug,
      name: displayName,
      displayName,
      family,
      category: tags.includes("v") ? "vision" : tags.includes("c") ? "coding" : tags.includes("r") ? "reasoning" : "fast",
      categoryLabel: tags.includes("v") ? "Vision & Multimodal" : tags.includes("c") ? "Coding & Agentic" : "General & Reasoning",
      description: `${displayName} (${family}) with ${Math.round(ctx / 1000)}K context window.`,
      contextWindow: ctx,
      maxOutputTokens: Math.min(32768, Math.max(4096, Math.floor(ctx / 4))),
      backendTarget: backendId,
      fallbackChain: [backendId],
      isFree: false,
      freeDailyTokens: 0,
      aliases,
      recommendedForAgents: tags.includes("t"),
      supportsNativeTools: tags.includes("t"),
      supportsStreamingTools: tags.includes("t"),
      supportsVision: tags.includes("v"),
      supportsReasoning: tags.includes("r"),
      pricing: {
        inr: { prompt: 900, completion: 2700 },
        usd: { prompt: 0.1, completion: 0.3 },
        freeDailyTokens: 0,
      },
    });
  }
}

appendVerifiedSybilCuratedModels();

function assertRegistryIntegrity(): void {
  const seen = new Set<string>();

  for (const entry of CURATED_MODELS) {
    if (!VERIFIED_BACKEND_MODELS[entry.backendTarget]) {
      throw new Error(
        `Curated model "${entry.slug}" references unknown backend "${entry.backendTarget}".`
      );
    }

    if (!entry.fallbackChain.includes(entry.backendTarget)) {
      throw new Error(
        `Curated model "${entry.slug}" must include its backend target in the fallback chain.`
      );
    }

    for (const backendId of entry.fallbackChain) {
      if (!VERIFIED_BACKEND_MODELS[backendId]) {
        throw new Error(
          `Curated model "${entry.slug}" references unknown fallback backend "${backendId}".`
        );
      }
    }

    const identifiers = [entry.slug, ...entry.aliases];
    for (const identifier of identifiers) {
      const normalized = identifier.trim().toLowerCase();
      if (!normalized) {
        throw new Error(`Curated model "${entry.slug}" contains an empty identifier.`);
      }
      if (seen.has(normalized)) {
        throw new Error(`Duplicate curated model identifier "${identifier}".`);
      }
      seen.add(normalized);
    }
  }
}

assertRegistryIntegrity();

export class ModelAliasRegistry {
  private static lookupMap: Map<string, CuratedModelEntry> = new Map();

  private static init() {
    if (this.lookupMap.size > 0) return;
    for (const model of CURATED_MODELS) {
      this.lookupMap.set(model.slug.toLowerCase(), model);
      for (const alias of model.aliases) {
        this.lookupMap.set(alias.toLowerCase(), model);
      }
    }
  }

  public static resolve(slug: string): CuratedModelEntry | undefined {
    this.init();
    if (!slug) return undefined;
    return this.lookupMap.get(slug.trim().toLowerCase());
  }

  public static resolveToBackend(slug: string): {
    entry: CuratedModelEntry;
    backend: BackendModel;
    fallbackChain: BackendModel[];
  } | null {
    const entry = this.resolve(slug);
    if (!entry) return null;

    const backend = VERIFIED_BACKEND_MODELS[entry.backendTarget];
    if (!backend) {
      throw new Error(
        `Curated model "${entry.slug}" references unknown backend "${entry.backendTarget}".`
      );
    }

    const fallbackChain: BackendModel[] = [];
    for (const backendId of entry.fallbackChain) {
      const candidate = VERIFIED_BACKEND_MODELS[backendId];
      if (!candidate) {
        throw new Error(
          `Curated model "${entry.slug}" references unknown fallback backend "${backendId}".`
        );
      }
      if (!fallbackChain.some((item) => item.id === candidate.id)) {
        fallbackChain.push(candidate);
      }
    }

    if (!fallbackChain.some((item) => item.id === backend.id)) {
      fallbackChain.unshift(backend);
    }

    return { entry, backend, fallbackChain };
  }

  public static getAllCuratedModels(): CuratedModelEntry[] {
    return CURATED_MODELS;
  }

  public static getModelsByCategory(category: CuratedCategory): CuratedModelEntry[] {
    return CURATED_MODELS.filter((model) => model.category === category);
  }

  public static isNativeToolCapable(slug: string): boolean {
    return this.resolve(slug)?.supportsNativeTools ?? false;
  }

  public static getOpenAiModelsList(): Array<Record<string, unknown>> {
    return CURATED_MODELS.map((model) => ({
      id: model.slug,
      object: "model",
      created: 1710000000,
      owned_by: "prorouter",
      name: model.name,
      display_name: model.displayName,
      family: model.family,
      category: model.category,
      category_label: model.categoryLabel,
      description: model.description,
      context_length: model.contextWindow,
      max_output_tokens: model.maxOutputTokens,
      recommended_for_agents: model.recommendedForAgents,
      capabilities: {
        tools: model.supportsNativeTools,
        streaming_tools: model.supportsStreamingTools,
        vision: model.supportsVision,
        reasoning: model.supportsReasoning,
        streaming: true,
      },
      pricing: {
        inr: model.pricing.inr,
        usd: model.pricing.usd,
        free_daily_tokens: model.freeDailyTokens,
      },
    }));
  }
}
