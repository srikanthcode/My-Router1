import type { CategoryGuideConfig } from "@/components/seo/CategoryGuidePage";

export const CATEGORY_GUIDES: Record<string, CategoryGuideConfig> = {
  "ai-gateways": {
    path: "/ai-gateways",
    eyebrow: "AI Gateways",
    h1: "AI Gateways: Architecture, Routing & Provider Comparison",
    subtitle:
      "Understand how modern AI gateways unify multiple foundation model providers behind one API key, centralized usage tracking, failover routing, and predictable billing.",
    directAnswerTitle: "What is an AI gateway?",
    directAnswer:
      "An AI gateway is a unified API layer sitting between your applications and upstream AI model providers. Instead of maintaining separate SDKs, API keys, rate-limit logic, and billing accounts for every model lab, developers send OpenAI- or Anthropic-compatible requests to one gateway endpoint (such as https://www.prorouter.in/v1) that handles routing, metering, and fallback.",
    highlights: [
      { label: "Unified Interface", title: "One Endpoint", body: "Call /v1/chat/completions, /v1/responses, and /v1/messages from a single key." },
      { label: "Reliability", title: "Multi-Provider Failover", body: "Route requests across configured upstream providers when routes degrade." },
      { label: "Billing Flexibility", title: "INR UPI & USD", body: "Prepaid wallet top-ups starting from ₹1 INR via Razorpay plus USD support." },
    ],
    sections: [
      {
        heading: "Three distinct types of AI gateway products",
        paragraphs: [
          "1. Hosted Multi-Model Gateways (e.g., ProRouter, OpenRouter, Vercel AI Gateway): aggregate model access and billing under one API key.",
          "2. Proxy & Observability Gateways (e.g., Cloudflare AI Gateway, Portkey, Helicone): sit in front of your own upstream provider keys (BYOK) for caching and telemetry.",
          "3. Direct Hosted Inference Providers (e.g., DeepInfra, Together AI, Fireworks AI, Groq): operate GPU/LPU hardware serving open-weights models directly.",
        ],
      },
      {
        heading: "How to evaluate an AI gateway for production",
        paragraphs: [
          "Evaluate protocol compatibility (OpenAI SDK vs Anthropic Messages), actual per-token input/output pricing, rate limits and concurrency ceilings, payment methods available in your region, data retention disclosures, and per-key spending limits.",
        ],
      },
    ],
    codeTitle: "Python — Calling ProRouter AI Gateway",
    codeSnippet: `from openai import OpenAI

client = OpenAI(
    base_url="https://www.prorouter.in/v1",
    api_key="YOUR_PROROUTER_API_KEY",
)

resp = client.chat.completions.create(
    model="deepseek-v4.1-flash",
    messages=[{"role": "user", "content": "Explain AI gateway failover in 3 bullets."}],
)
print(resp.choices[0].message.content)`,
    faqs: [
      {
        q: "How is ProRouter operated?",
        a: "ProRouter (https://www.prorouter.in) is operated by Aixphonic (https://www.aixphonic.com) and serves Indian and global developers with OpenAI- and Anthropic-compatible multi-model routing.",
      },
      {
        q: "Can I use ProRouter without an international credit card?",
        a: "Yes. Verified accounts start with 1,000,000 free daily tokens on designated models, and prepaid wallet top-ups support INR via Razorpay UPI, RuPay, domestic cards, and NetBanking from ₹1.",
      },
    ],
    relatedLinks: [
      { label: "LLM Gateways", href: "/llm-gateways" },
      { label: "Compare 73+ Providers", href: "/alternatives" },
      { label: "ProRouter vs OpenRouter", href: "/alternatives/openrouter" },
      { label: "Free AI Router", href: "/free-ai-router" },
    ],
  },
  "llm-gateways": {
    path: "/llm-gateways",
    eyebrow: "LLM Gateways",
    h1: "LLM Gateways: Multi-Provider Routing & Cost Control",
    subtitle:
      "Design resilient production LLM applications using unified request schemas, model fallback chains, key-level budgets, and transparent per-token metering.",
    directAnswerTitle: "Why do engineering teams adopt an LLM gateway?",
    directAnswer:
      "An LLM gateway decouples application code from individual model vendors. Teams can swap models by changing a single `model` string, enforce per-key budgets, track prompt/completion token usage, and handle provider rate limits or downtime centrally.",
    highlights: [
      { label: "Protocol", title: "OpenAI & Anthropic", body: "Supports OpenAI Chat Completions, Responses API, and Anthropic Messages bridge." },
      { label: "Governance", title: "Per-Key Controls", body: "Apply spending caps, model allowlists, and expiration dates per API key." },
      { label: "Transparency", title: "Metered Usage", body: "Inspect input tokens, output tokens, and INR/USD charges per request." },
    ],
    sections: [
      {
        heading: "Key architectural capabilities",
        paragraphs: [
          "Standardizing on an LLM gateway prevents vendor lock-in across DeepSeek, Qwen, Claude, GPT, Gemini, and open-weights models. ProRouter tracks actual route capabilities — streaming, tool calling, reasoning, and vision — per model rather than assuming every endpoint shares identical support.",
        ],
      },
    ],
    codeTitle: "cURL — Inspect Live Models via ProRouter",
    codeSnippet: `curl https://www.prorouter.in/v1/models \\
  -H "Authorization: Bearer $PROROUTER_API_KEY"`,
    faqs: [
      {
        q: "Does ProRouter support streaming responses?",
        a: "Yes. Set `stream: true` on `POST /v1/chat/completions` to receive Server-Sent Events (SSE) for streaming-capable model routes.",
      },
      {
        q: "Are data retention policies identical across all models?",
        a: "No. Data retention depends on the upstream model route. Routes without a verified zero-retention guarantee are labeled `unknown`.",
      },
    ],
    relatedLinks: [
      { label: "AI Gateways Guide", href: "/ai-gateways" },
      { label: "Multi-Model API", href: "/multi-model-api" },
      { label: "OpenAI-Compatible API", href: "/openai-compatible-api" },
      { label: "Pricing & Plans", href: "/pricing" },
    ],
  },
  "multi-model-api": {
    path: "/multi-model-api",
    eyebrow: "Multi-Model API",
    h1: "Multi-Model AI API — One Key Across Foundation Models",
    subtitle:
      "Call DeepSeek, Qwen, Claude, GPT, Gemini, and open-weights models through one consistent REST API without rewriting your client code.",
    directAnswerTitle: "How to access multiple AI models through one API?",
    directAnswer:
      "Point your existing OpenAI SDK client to `https://www.prorouter.in/v1`, authenticate with your ProRouter API key, and pass any supported model ID in the `model` field. ProRouter normalizes request routing, billing, and usage accounting across providers.",
    highlights: [
      { label: "Catalog", title: "Broad Model Families", body: "Switch between coding, reasoning, chat, and general-purpose models by slug." },
      { label: "Free Tier", title: "1M Tokens / Day", body: "Shared daily free quota on designated models resetting midnight IST." },
      { label: "Billing", title: "Single Wallet", body: "One prepaid INR/USD balance covers every enabled model route." },
    ],
    sections: [
      {
        heading: "Matching model selection to task complexity",
        paragraphs: [
          "Production systems rarely need the largest frontier model for every call. Route high-volume extraction, drafts, and fast coding loops to low-cost or free-tier flash models, and reserve premium models for ambiguous planning or complex code review.",
        ],
      },
    ],
    codeTitle: "TypeScript — Switching Models with One Client",
    codeSnippet: `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "https://www.prorouter.in/v1",
  apiKey: process.env.PROROUTER_API_KEY,
});

for (const model of ["deepseek-v4.1-flash", "qwen3.8-27b"]) {
  const out = await client.chat.completions.create({
    model,
    messages: [{ role: "user", content: "Write a 1-line regex for email validation." }],
  });
  console.log(model, out.choices[0].message.content);
}`,
    faqs: [
      {
        q: "Can I compare pricing across models before integrating?",
        a: "Yes. Use /compare and /pricing-calculator to inspect per-million token input and output costs in INR and USD.",
      },
    ],
    relatedLinks: [
      { label: "Model Directory", href: "/models" },
      { label: "Compare Models", href: "/compare" },
      { label: "Pricing Calculator", href: "/pricing-calculator" },
      { label: "Unified AI API", href: "/unified-ai-api" },
    ],
  },
  "unified-ai-api": {
    path: "/unified-ai-api",
    eyebrow: "Unified AI API",
    h1: "Unified AI API — OpenAI & Anthropic Protocol Bridge",
    subtitle:
      "Standardize application integrations on one unified AI gateway supporting OpenAI Chat Completions, Responses, and Anthropic Messages.",
    directAnswerTitle: "What makes an AI API unified?",
    directAnswer:
      "A unified AI API exposes consistent authentication, request/response formats, streaming behavior, and billing across multiple underlying model providers — allowing teams to change models, budgets, and fallback rules without redeploying SDK integrations.",
    highlights: [
      { label: "OpenAI API", title: "/v1/chat/completions", body: "Drop-in endpoint for OpenAI Python, Node, Go, and REST clients." },
      { label: "Anthropic Bridge", title: "/v1/messages", body: "Compatibility layer for tools such as Claude Code CLI." },
      { label: "Responses API", title: "/v1/responses", body: "Supports modern OpenAI Responses-style integrations." },
    ],
    sections: [
      {
        heading: "Authentication & key management",
        paragraphs: [
          "Pass `Authorization: Bearer pro_sk_live_...` for OpenAI endpoints or `x-api-key: pro_sk_live_...` for Anthropic bridge calls. Scoped keys let you separate staging, production, and coding-agent usage.",
        ],
      },
    ],
    codeTitle: "Anthropic Messages Bridge — Claude Code Env Setup",
    codeSnippet: `export ANTHROPIC_BASE_URL="https://www.prorouter.in"
export ANTHROPIC_API_KEY="$PROROUTER_API_KEY"
claude --model deepseek-v4.1-flash-1214-free`,
    faqs: [
      {
        q: "Does every model support every OpenAI or Anthropic parameter?",
        a: "No. Tool calling, reasoning fields, vision, and JSON mode depend on the target model route's verified capabilities shown on its /models page.",
      },
    ],
    relatedLinks: [
      { label: "API Documentation", href: "/docs" },
      { label: "OpenCode Setup", href: "/integrations/opencode" },
      { label: "AI Gateway for Coding Agents", href: "/ai-gateway-for-coding-agents" },
      { label: "Multi-Model API", href: "/multi-model-api" },
    ],
  },
  "openai-compatible-api": {
    path: "/openai-compatible-api",
    eyebrow: "OpenAI-Compatible API",
    h1: "OpenAI-Compatible API Gateway & SDK Integration Guide",
    subtitle:
      "Connect existing OpenAI Python, JavaScript, LangChain, Vercel AI SDK, and terminal coding clients to ProRouter by changing only baseURL and apiKey.",
    directAnswerTitle: "Which OpenAI-compatible endpoints does ProRouter expose?",
    directAnswer:
      "ProRouter exposes `GET https://www.prorouter.in/v1/models`, `POST https://www.prorouter.in/v1/chat/completions`, and `POST https://www.prorouter.in/v1/responses` using standard Bearer token authentication.",
    highlights: [
      { label: "Base URL", title: "prorouter.in/v1", body: "Drop-in replacement for OpenAI SDK base_url / baseURL settings." },
      { label: "Streaming", title: "SSE Supported", body: "Low-overhead Server-Sent Events streaming on streaming-capable models." },
      { label: "Tools", title: "Function Calling", body: "Pass `tools` and `tool_choice` on models with verified tool-calling support." },
    ],
    sections: [
      {
        heading: "Migrating an existing OpenAI SDK app",
        paragraphs: [
          "No custom wrapper library is needed. Initialize your existing OpenAI client with `base_url=\"https://www.prorouter.in/v1\"` and a ProRouter key, then select any active model ID from `GET /v1/models`.",
        ],
      },
    ],
    codeTitle: "Python — OpenAI SDK Drop-In",
    codeSnippet: `from openai import OpenAI

client = OpenAI(
    base_url="https://www.prorouter.in/v1",
    api_key="YOUR_PROROUTER_API_KEY",
)

print(client.models.list().data[:5])`,
    faqs: [
      {
        q: "Are OpenAI-specific fine-tuned IDs supported?",
        a: "No. Use the active canonical model slugs returned by GET https://www.prorouter.in/v1/models.",
      },
    ],
    relatedLinks: [
      { label: "OpenRouter Migration Guide", href: "/docs/migration/openrouter" },
      { label: "API Docs", href: "/docs" },
      { label: "Model Directory", href: "/models" },
      { label: "Free AI Router", href: "/free-ai-router" },
    ],
  },
  "ai-gateway-for-developers": {
    path: "/ai-gateway-for-developers",
    eyebrow: "Developer Infrastructure",
    h1: "AI Gateway for Developers — Built for Fast Shipping",
    subtitle:
      "Get started in minutes with zero international card requirement, 1M daily free tokens, ₹1+ INR UPI wallet top-ups, and clean API key controls.",
    directAnswerTitle: "What should developers look for in an AI gateway?",
    directAnswer:
      "Developers need fast onboarding, clear error messages, standard OpenAI/Anthropic SDK support, transparent token pricing, reliable streaming, and friction-free billing in their local currency.",
    highlights: [
      { label: "Onboarding", title: "Zero Card to Start", body: "Sign up and test immediately with 1,000,000 free tokens/day on designated models." },
      { label: "Billing", title: "INR UPI from ₹1", body: "Ideal for Indian students, solo founders, and agile product teams." },
      { label: "Observability", title: "Usage Logs", body: "Review request tokens, cost, and model status from the dashboard." },
    ],
    sections: [
      {
        heading: "Built by Aixphonic for real developer workflows",
        paragraphs: [
          "ProRouter is built by Aixphonic to remove multi-vendor API and foreign-exchange friction. Monthly bundles (Text Combo 4 at ₹100/month and Text Combo 10 at ₹300/month) complement pay-as-you-go wallet billing with explicit opt-in overage protection.",
        ],
      },
    ],
    codeTitle: "Quick Health & First Request",
    codeSnippet: `curl https://www.prorouter.in/v1/chat/completions \\
  -H "Authorization: Bearer $PROROUTER_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"qwen3.8-27b","messages":[{"role":"user","content":"Say ok"}]}'`,
    faqs: [
      {
        q: "Does prepaid wallet credit expire?",
        a: "No. Unused Pay-As-You-Go prepaid wallet credits do not expire.",
      },
    ],
    relatedLinks: [
      { label: "Free AI Router", href: "/free-ai-router" },
      { label: "AI API India", href: "/ai-api-india" },
      { label: "Coding Agents Guide", href: "/ai-gateway-for-coding-agents" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  "ai-gateway-for-coding-agents": {
    path: "/ai-gateway-for-coding-agents",
    eyebrow: "Coding Agents",
    h1: "AI Gateway for Coding Agents — OpenCode, Cline, Kilo Code & Claude Code",
    subtitle:
      "Connect terminal and IDE coding agents to tool-calling AI models through one unified OpenAI- & Anthropic-compatible API gateway.",
    directAnswerTitle: "Which AI gateways work with coding agents?",
    directAnswer:
      "Coding agents such as OpenCode, Cline, Kilo Code, Roo Code, Cursor, and Aider connect to any OpenAI-compatible gateway (`https://www.prorouter.in/v1`). Claude Code connects through ProRouter's Anthropic Messages compatibility bridge (`https://www.prorouter.in`).",
    highlights: [
      { label: "Tool Calling", title: "Agent-Ready Models", body: "Verified tool-calling routes for multi-step file editing and shell execution." },
      { label: "Context", title: "Up to 1M Tokens", body: "Long-context options such as deepseek-v4.1-flash-1214-free for large repos." },
      { label: "Cost Control", title: "INR Budgets", body: "Set per-key spending limits so runaway agent loops never surprise you." },
    ],
    sections: [
      {
        heading: "Recommended coding agent setup",
        paragraphs: [
          "Create a dedicated API key with a clear monthly spending cap for each coding agent. Verify tool-calling support in the /coding-models directory before running autonomous multi-step loops.",
        ],
      },
    ],
    codeTitle: "opencode.json — ProRouter Configuration",
    codeSnippet: `{
  "provider": {
    "prorouter": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "ProRouter",
      "options": {
        "baseURL": "https://www.prorouter.in/v1",
        "apiKey": "{env:PROROUTER_API_KEY}"
      }
    }
  }
}`,
    faqs: [
      {
        q: "Is deepseek-v4.1-flash-1214-free suitable for OpenCode?",
        a: "Yes. It supports 1M context, native tool calling, reasoning, and streaming under fair-use limits (60 RPM, 8 concurrent streams).",
      },
    ],
    relatedLinks: [
      { label: "OpenCode Integration Guide", href: "/integrations/opencode" },
      { label: "Coding Models Directory", href: "/coding-models" },
      { label: "OpenRouter Alternative", href: "/alternatives/openrouter" },
      { label: "OpenRouter Migration Guide", href: "/docs/migration/openrouter" },
    ],
  },
};
