export type ProviderCategory =
  | "Multi-Model Gateway"
  | "Hosted Inference Provider"
  | "Direct AI Lab / Cloud"
  | "Proxy & Observability Gateway";

export interface AlternativeProvider {
  slug: string;
  name: string;
  category: ProviderCategory;
  website?: string;
  typicalBilling: string;
  primaryStrength: string;
  whySwitchToProRouter: string;
  relatedSlugs: string[];
  popular?: boolean;
}

export const ALTERNATIVE_PROVIDERS: AlternativeProvider[] = [
  // --- Top Multi-Model Gateways & Routers ---
  {
    slug: "openrouter",
    name: "OpenRouter",
    category: "Multi-Model Gateway",
    website: "https://openrouter.ai",
    typicalBilling: "USD card / crypto balance; international FX fees often apply for Indian cards",
    primaryStrength: "Large global marketplace catalog with broad long-tail community model availability",
    whySwitchToProRouter:
      "Native INR wallet top-ups via Razorpay UPI, RuPay, domestic cards, and NetBanking from ₹1, plus 1M shared free tokens/day and ₹1 launch access to 1M-context deepseek-v4.1-flash-1214-free.",
    relatedSlugs: ["kilo-gateway", "vercel-ai-gateway", "nanogpt", "llm-gateway", "requesty"],
    popular: true,
  },
  {
    slug: "kilo-gateway",
    name: "Kilo Gateway",
    category: "Multi-Model Gateway",
    website: "https://kilo.ai",
    typicalBilling: "USD-denominated developer credits",
    primaryStrength: "Integrated multi-model routing tailored for Kilo Code workflows",
    whySwitchToProRouter:
      "Works directly inside Kilo Code, Cline, OpenCode, and Claude Code with one OpenAI/Anthropic-compatible key and INR UPI billing starting from ₹1.",
    relatedSlugs: ["openrouter", "opencode", "cline-pass", "llm-gateway"],
    popular: true,
  },
  {
    slug: "vercel-ai-gateway",
    name: "Vercel AI Gateway",
    category: "Multi-Model Gateway",
    website: "https://vercel.com",
    typicalBilling: "USD Vercel account billing and cloud usage metering",
    primaryStrength: "Tight integration with Vercel deployments and AI SDK",
    whySwitchToProRouter:
      "Drop-in OpenAI-compatible gateway usable from any stack (Next.js, Python, Node, CLI agents) with native INR UPI billing from ₹1 and predictable monthly bundles.",
    relatedSlugs: ["openrouter", "cloudflare-ai-gateway", "portkey", "helicone"],
    popular: true,
  },
  {
    slug: "nanogpt",
    name: "NanoGPT",
    category: "Multi-Model Gateway",
    website: "https://nano-gpt.com",
    typicalBilling: "USD / crypto pay-per-prompt credit balance",
    primaryStrength: "Broad catalog of text and media models with flexible pay-per-use access",
    whySwitchToProRouter:
      "Indian Rupee (INR) prepaid wallet via UPI from ₹1 with zero international card friction, plus 1M daily free developer tokens.",
    relatedSlugs: ["openrouter", "venice-ai", "eden-ai", "token-harbor"],
    popular: true,
  },
  {
    slug: "eden-ai",
    name: "Eden AI",
    category: "Multi-Model Gateway",
    website: "https://edenai.co",
    typicalBilling: "USD / EUR usage-based billing",
    primaryStrength: "Unified enterprise wrapper spanning text, OCR, speech, and vision vendors",
    whySwitchToProRouter:
      "Simple developer-first OpenAI/Anthropic compatibility with transparent INR/USD per-token pricing, ₹1 minimum recharge, and no complex enterprise minimums.",
    relatedSlugs: ["openrouter", "aiml-api", "requesty", "302-ai"],
    popular: true,
  },
  {
    slug: "trustedrouter",
    name: "TrustedRouter",
    category: "Multi-Model Gateway",
    website: "https://trustedrouter.com",
    typicalBilling: "USD prepaid API balance",
    primaryStrength: "Curated multi-model routing catalog",
    whySwitchToProRouter:
      "Native Razorpay UPI/INR billing from ₹1, daily free token allowance (1M/day), and fixed monthly bundle plans alongside PAYG.",
    relatedSlugs: ["openrouter", "llm-gateway", "fastrouter", "steadyrouter"],
  },
  {
    slug: "merge-gateway",
    name: "Merge Gateway",
    category: "Multi-Model Gateway",
    website: "https://merge.dev",
    typicalBilling: "USD platform/API plans",
    primaryStrength: "Unified API integration focus for B2B SaaS teams",
    whySwitchToProRouter:
      "Focused LLM routing across chat, coding, and reasoning models with ₹1+ INR UPI wallet top-ups and zero setup barriers for solo builders and startups.",
    relatedSlugs: ["openrouter", "eden-ai", "llm-gateway", "portkey"],
  },
  {
    slug: "llm-gateway",
    name: "LLM Gateway",
    category: "Multi-Model Gateway",
    website: "https://llmgateway.io",
    typicalBilling: "USD API credits / provider routing",
    primaryStrength: "Multi-provider model routing with developer telemetry",
    whySwitchToProRouter:
      "Offers both OpenAI (/v1) and Anthropic (/v1/messages) compatibility with native INR UPI billing from ₹1 and predictable monthly bundle allowances.",
    relatedSlugs: ["openrouter", "devpass", "requesty", "aihubmix"],
    popular: true,
  },
  {
    slug: "devpass",
    name: "DevPass (LLM Gateway)",
    category: "Multi-Model Gateway",
    typicalBilling: "USD developer credit billing",
    primaryStrength: "Multi-model API access geared toward engineering teams",
    whySwitchToProRouter:
      "Built for Indian and global developers needing UPI/RuPay billing from ₹1, daily free developer tokens, and coding-agent compatibility out of the box.",
    relatedSlugs: ["llm-gateway", "openrouter", "opencode", "kilo-gateway"],
  },
  {
    slug: "concentrate",
    name: "Concentrate",
    category: "Multi-Model Gateway",
    typicalBilling: "USD API billing",
    primaryStrength: "Aggregated access across multiple hosted LLMs",
    whySwitchToProRouter:
      "Transparent INR & USD per-token wallet starting at ₹1 with Razorpay UPI and 1M daily free tokens on designated models.",
    relatedSlugs: ["openrouter", "aihubmix", "requesty", "zenmux"],
  },
  {
    slug: "aihubmix",
    name: "AIHubMix",
    category: "Multi-Model Gateway",
    website: "https://aihubmix.com",
    typicalBilling: "USD / international card balance",
    primaryStrength: "Aggregates global and Asian foundation model endpoints",
    whySwitchToProRouter:
      "Seamless INR UPI checkout via Razorpay from ₹1, ₹1 launch access to deepseek-v4.1-flash-1214-free, and direct OpenAI/Anthropic SDK compatibility.",
    relatedSlugs: ["302-ai", "openrouter", "zenmux", "siliconflow"],
    popular: true,
  },
  {
    slug: "opencode",
    name: "OpenCode",
    category: "Multi-Model Gateway",
    website: "https://opencode.ai",
    typicalBilling: "BYOK or USD coding plan subscriptions",
    primaryStrength: "Dedicated terminal coding agent workflow",
    whySwitchToProRouter:
      "Pair OpenCode directly with ProRouter as your OpenAI-compatible provider — pay in INR via UPI from ₹1 with tool-calling coding models and a ₹1 launch pass.",
    relatedSlugs: ["opencode-go", "kilo-gateway", "cline-pass", "openrouter"],
    popular: true,
  },
  {
    slug: "opencode-go",
    name: "OpenCode Go",
    category: "Multi-Model Gateway",
    typicalBilling: "USD subscription billing",
    primaryStrength: "Bundled coding-agent model access",
    whySwitchToProRouter:
      "INR-native monthly combos (Text Combo 4 at ₹100/mo, Text Combo 10 at ₹300/mo) and PAYG top-ups from ₹1 for OpenCode, Cline, and Claude Code.",
    relatedSlugs: ["opencode", "kilo-gateway", "cline-pass", "openrouter"],
  },
  {
    slug: "orcarouter",
    name: "OrcaRouter",
    category: "Multi-Model Gateway",
    typicalBilling: "USD credit billing",
    primaryStrength: "Multi-model LLM routing across providers",
    whySwitchToProRouter:
      "Provides India-localized INR UPI payments from ₹1, automatic failover routing, and transparent catalog pricing.",
    relatedSlugs: ["openrouter", "fastrouter", "lowrouter", "steadyrouter"],
  },
  {
    slug: "aiml-api",
    name: "AI/ML API",
    category: "Multi-Model Gateway",
    website: "https://aimlapi.com",
    typicalBilling: "USD credit packages / subscriptions",
    primaryStrength: "Broad catalog covering text, audio, image, and video models",
    whySwitchToProRouter:
      "Zero international FX overhead for Indian teams — start with 1M free tokens/day and recharge from ₹1 via UPI, RuPay, or NetBanking.",
    relatedSlugs: ["eden-ai", "302-ai", "openrouter", "novita-ai"],
    popular: true,
  },
  {
    slug: "302-ai",
    name: "302.AI",
    category: "Multi-Model Gateway",
    website: "https://302.ai",
    typicalBilling: "USD prepaid credits",
    primaryStrength: "All-in-one AI gateway plus ready-to-use apps",
    whySwitchToProRouter:
      "Developer-centric OpenAI/Anthropic gateway with Razorpay INR/UPI wallet from ₹1, monthly bundles, and 1M daily free tokens.",
    relatedSlugs: ["aihubmix", "aiml-api", "openrouter", "nanogpt"],
    popular: true,
  },
  {
    slug: "requesty",
    name: "Requesty",
    category: "Multi-Model Gateway",
    website: "https://requesty.ai",
    typicalBilling: "USD usage-based gateway billing",
    primaryStrength: "Enterprise routing, fallback policies, and spend visibility",
    whySwitchToProRouter:
      "Per-key spend limits, model allowlists, INR UPI recharge from ₹1, and Anthropic `/v1/messages` compatibility for Claude Code.",
    relatedSlugs: ["openrouter", "portkey", "helicone", "llm-gateway"],
    popular: true,
  },
  {
    slug: "cortecs",
    name: "Cortecs",
    category: "Multi-Model Gateway",
    website: "https://cortecs.ai",
    typicalBilling: "EUR / USD inference routing",
    primaryStrength: "EU-focused multi-model routing",
    whySwitchToProRouter:
      "India-friendly INR billing via UPI/Razorpay starting at ₹1 alongside USD access and daily free developer allowances.",
    relatedSlugs: ["openrouter", "scaleway", "ovhcloud", "requesty"],
  },
  {
    slug: "venice-ai",
    name: "Venice AI",
    category: "Multi-Model Gateway",
    website: "https://venice.ai",
    typicalBilling: "USD subscription / crypto / API credits",
    primaryStrength: "Privacy-oriented inference experience",
    whySwitchToProRouter:
      "Unified developer API gateway with transparent INR/USD billing from ₹1, explicit route retention labels, and coding-agent tool calling.",
    relatedSlugs: ["nanogpt", "openrouter", "chutes", "featherless-ai"],
    popular: true,
  },
  {
    slug: "zenmux",
    name: "ZenMux",
    category: "Multi-Model Gateway",
    website: "https://zenmux.ai",
    typicalBilling: "USD API billing",
    primaryStrength: "Multi-model router focused on developer API access",
    whySwitchToProRouter:
      "Instant Razorpay UPI/INR wallet from ₹1, 1M free tokens/day, and fixed monthly combo bundles.",
    relatedSlugs: ["ofox", "aihubmix", "openrouter", "requesty"],
  },
  {
    slug: "ofox",
    name: "Ofox",
    category: "Multi-Model Gateway",
    website: "https://ofox.ai",
    typicalBilling: "USD API billing",
    primaryStrength: "Multi-model inference routing",
    whySwitchToProRouter:
      "Accessible INR payments via UPI from ₹1, OpenAI & Anthropic protocol compatibility, and verified model catalog specs.",
    relatedSlugs: ["zenmux", "openrouter", "token-harbor", "fastrouter"],
  },
  {
    slug: "abacus-ai",
    name: "Abacus AI",
    category: "Multi-Model Gateway",
    website: "https://abacus.ai",
    typicalBilling: "USD subscription tiers",
    primaryStrength: "End-to-end AI platform combining chat, agents, and API access",
    whySwitchToProRouter:
      "Pure pay-as-you-go API wallet from ₹1 INR with zero forced monthly lock-in and full OpenAI SDK drop-in compatibility.",
    relatedSlugs: ["openrouter", "poe", "vercel-ai-gateway", "eden-ai"],
  },
  {
    slug: "cloudflare-ai-gateway",
    name: "Cloudflare AI Gateway",
    category: "Proxy & Observability Gateway",
    website: "https://developers.cloudflare.com/ai-gateway/",
    typicalBilling: "BYOK proxy plus upstream provider USD billing",
    primaryStrength: "Edge caching, rate limiting, and analytics in front of your own provider keys",
    whySwitchToProRouter:
      "No need to sign up for 10 separate upstream API keys or international cards — ProRouter bundles routing and INR UPI billing in one wallet.",
    relatedSlugs: ["portkey", "helicone", "vercel-ai-gateway", "openrouter"],
    popular: true,
  },
  {
    slug: "portkey",
    name: "Portkey",
    category: "Proxy & Observability Gateway",
    website: "https://portkey.ai",
    typicalBilling: "Platform SaaS billing plus BYOK upstream costs",
    primaryStrength: "Enterprise AI gateway, guardrails, and observability",
    whySwitchToProRouter:
      "Single prepaid INR/USD wallet with direct model access from ₹1, eliminating the need to manage separate billing accounts for each provider.",
    relatedSlugs: ["helicone", "cloudflare-ai-gateway", "requesty", "openrouter"],
    popular: true,
  },
  {
    slug: "helicone",
    name: "Helicone",
    category: "Proxy & Observability Gateway",
    website: "https://helicone.ai",
    typicalBilling: "Observability tier billing plus BYOK upstream costs",
    primaryStrength: "Logging, caching, and cost analytics proxy for LLM apps",
    whySwitchToProRouter:
      "Built-in usage tracking and per-key budgets paired directly with unified INR UPI inference billing starting at ₹1.",
    relatedSlugs: ["portkey", "cloudflare-ai-gateway", "requesty", "openrouter"],
    popular: true,
  },
  {
    slug: "fastrouter",
    name: "FastRouter",
    category: "Multi-Model Gateway",
    website: "https://fastrouter.ai",
    typicalBilling: "USD prepaid balance",
    primaryStrength: "Latency-aware multi-model API routing",
    whySwitchToProRouter:
      "Native INR UPI payments from ₹1, multi-provider failover, and daily free tokens for prototyping.",
    relatedSlugs: ["openrouter", "lowrouter", "steadyrouter", "tokenrouter"],
  },
  {
    slug: "lowrouter",
    name: "LowRouter",
    category: "Multi-Model Gateway",
    typicalBilling: "USD credit balance",
    primaryStrength: "Budget-oriented multi-model routing",
    whySwitchToProRouter:
      "Low-cost INR developer rates starting from ₹1 top-up, 1M daily free tokens, and transparent per-million token pricing.",
    relatedSlugs: ["fastrouter", "openrouter", "unorouter", "steadyrouter"],
  },
  {
    slug: "steadyrouter",
    name: "SteadyRouter",
    category: "Multi-Model Gateway",
    typicalBilling: "USD API credits",
    primaryStrength: "Reliability-focused multi-model routing",
    whySwitchToProRouter:
      "Combines multi-provider failover with INR UPI billing from ₹1 and Anthropic Messages compatibility.",
    relatedSlugs: ["fastrouter", "openrouter", "teamorouter", "korouter"],
  },
  {
    slug: "token-harbor",
    name: "Token Harbor",
    category: "Multi-Model Gateway",
    website: "https://tokenharbor.ai",
    typicalBilling: "USD token credit billing",
    primaryStrength: "Aggregated multi-model token routing",
    whySwitchToProRouter:
      "Direct INR UPI/RuPay billing from ₹1 via Razorpay, ₹1 launch pass for 1M-context deepseek-v4.1-flash-1214-free, and 1M daily free tokens.",
    relatedSlugs: ["tokengo", "tokenrouter", "openrouter", "aihubmix"],
    popular: true,
  },
  {
    slug: "tokengo",
    name: "TokenGO",
    category: "Multi-Model Gateway",
    website: "https://tokengo.com",
    typicalBilling: "USD credit billing",
    primaryStrength: "Multi-model LLM API endpoint aggregation",
    whySwitchToProRouter:
      "India-friendly INR wallet from ₹1 with no credit expiration, Razorpay UPI checkout, and monthly combo bundles.",
    relatedSlugs: ["token-harbor", "tokenrouter", "openrouter", "unorouter"],
    popular: true,
  },
  {
    slug: "tokenrouter",
    name: "TokenRouter",
    category: "Multi-Model Gateway",
    website: "https://tokenrouter.com",
    typicalBilling: "USD API credits",
    primaryStrength: "Token-level LLM routing across providers",
    whySwitchToProRouter:
      "Transparent INR/USD pricing, ₹1 minimum recharge via UPI, and full Cline/OpenCode/Claude Code integration.",
    relatedSlugs: ["token-harbor", "tokengo", "openrouter", "unorouter"],
  },
  {
    slug: "unorouter",
    name: "UnoRouter",
    category: "Multi-Model Gateway",
    website: "https://unorouter.ai",
    typicalBilling: "USD API credits",
    primaryStrength: "Single-key routing across foundation models",
    whySwitchToProRouter:
      "Built for Indian and global developers with Razorpay UPI top-ups from ₹1 and predictable monthly bundles.",
    relatedSlugs: ["openrouter", "tokenrouter", "ai-router", "teamorouter"],
  },
  {
    slug: "ai-router",
    name: "AI-ROUTER",
    category: "Multi-Model Gateway",
    website: "https://ai-router.dev",
    typicalBilling: "USD developer billing",
    primaryStrength: "Simple OpenAI-compatible multi-model proxy",
    whySwitchToProRouter:
      "Adds INR UPI payments from ₹1, daily free tokens, Anthropic bridge support, and detailed per-key usage logs.",
    relatedSlugs: ["openrouter", "unorouter", "agentrouter", "fastrouter"],
  },
  {
    slug: "agentrouter",
    name: "AgentRouter",
    category: "Multi-Model Gateway",
    typicalBilling: "USD API billing",
    primaryStrength: "Routing focused on tool-calling agent workloads",
    whySwitchToProRouter:
      "Optimized for coding agents (OpenCode, Cline, Kilo Code, Claude Code) with INR UPI billing from ₹1.",
    relatedSlugs: ["openrouter", "ai-router", "opencode", "kilo-gateway"],
  },
  {
    slug: "bumo-router",
    name: "Bumo Router",
    category: "Multi-Model Gateway",
    typicalBilling: "USD credit balance",
    primaryStrength: "Multi-model gateway access",
    whySwitchToProRouter:
      "Native INR UPI checkout from ₹1, 1M free tokens/day, and clear capability labeling per model route.",
    relatedSlugs: ["openrouter", "korouter", "teamorouter", "teapot-router"],
  },
  {
    slug: "teamorouter",
    name: "TeamoRouter",
    category: "Multi-Model Gateway",
    typicalBilling: "USD credit balance",
    primaryStrength: "Aggregated LLM API access",
    whySwitchToProRouter:
      "Instant INR wallet starting at ₹1, Razorpay UPI support, and zero FX conversion hassle.",
    relatedSlugs: ["openrouter", "korouter", "bumo-router", "unorouter"],
  },
  {
    slug: "korouter",
    name: "KoRouter",
    category: "Multi-Model Gateway",
    typicalBilling: "USD credit balance",
    primaryStrength: "Multi-model API proxy",
    whySwitchToProRouter:
      "Offers INR billing from ₹1, monthly combo plans, and daily free tokens on designated models.",
    relatedSlugs: ["openrouter", "teamorouter", "bumo-router", "fastrouter"],
  },
  {
    slug: "teapot-router",
    name: "Teapot Router",
    category: "Multi-Model Gateway",
    typicalBilling: "USD API balance",
    primaryStrength: "Lightweight model routing gateway",
    whySwitchToProRouter:
      "Full OpenAI + Anthropic bridge compatibility with Razorpay UPI top-ups from ₹1 and transparent pricing.",
    relatedSlugs: ["openrouter", "bumo-router", "lowrouter", "ai-router"],
  },
  {
    slug: "opper",
    name: "Opper",
    category: "Multi-Model Gateway",
    website: "https://opper.ai",
    typicalBilling: "USD developer / team plans",
    primaryStrength: "Structured task completion and multi-model orchestration",
    whySwitchToProRouter:
      "Direct, low-overhead OpenAI-compatible gateway with INR UPI wallet recharge from ₹1.",
    relatedSlugs: ["openrouter", "requesty", "portkey", "llm-gateway"],
  },
  {
    slug: "poe",
    name: "Poe",
    category: "Multi-Model Gateway",
    website: "https://poe.com",
    typicalBilling: "USD consumer/creator subscriptions",
    primaryStrength: "Multi-bot consumer chat interface and creator ecosystem",
    whySwitchToProRouter:
      "Purpose-built developer API gateway (OpenAI `/v1` & Anthropic `/v1/messages`) with INR UPI billing from ₹1 and per-token transparency.",
    relatedSlugs: ["openrouter", "abacus-ai", "nanogpt", "venice-ai"],
  },
  {
    slug: "cline-pass",
    name: "ClinePass",
    category: "Multi-Model Gateway",
    typicalBilling: "USD subscription billing",
    primaryStrength: "Simplified model access tailored for Cline users",
    whySwitchToProRouter:
      "Works natively inside Cline, Roo Code, Kilo Code, and OpenCode with INR UPI top-ups from ₹1 or ₹100/₹300 monthly combos.",
    relatedSlugs: ["kilo-gateway", "opencode", "openrouter", "llm-gateway"],
  },

  // --- Major Hosted Inference Providers ---
  {
    slug: "novita-ai",
    name: "Novita AI",
    category: "Hosted Inference Provider",
    website: "https://novita.ai",
    typicalBilling: "USD serverless GPU & token credits",
    primaryStrength: "Fast open-weights model hosting and image/video APIs",
    whySwitchToProRouter:
      "Combine open-weights and frontier proprietary models behind a single INR/UPI wallet starting at ₹1 without international cards.",
    relatedSlugs: ["deepinfra", "siliconflow", "atlas-cloud", "together-ai"],
    popular: true,
  },
  {
    slug: "atlas-cloud",
    name: "Atlas Cloud",
    category: "Hosted Inference Provider",
    website: "https://atlascloud.ai",
    typicalBilling: "USD serverless inference credits",
    primaryStrength: "Multi-model open-weights inference hosting",
    whySwitchToProRouter:
      "Unified multi-provider gateway supporting both open and frontier models with INR UPI payments from ₹1.",
    relatedSlugs: ["novita-ai", "deepinfra", "chutes", "featherless-ai"],
  },
  {
    slug: "deepinfra",
    name: "DeepInfra",
    category: "Hosted Inference Provider",
    website: "https://deepinfra.com",
    typicalBilling: "USD credit card / pay-as-you-go billing",
    primaryStrength: "Competitive serverless inference for open-weights LLMs and embeddings",
    whySwitchToProRouter:
      "Access open-weights plus Claude/GPT/Gemini models in one API key with native INR UPI billing from ₹1 and automatic failover.",
    relatedSlugs: ["together-ai", "fireworks-ai", "novita-ai", "siliconflow"],
    popular: true,
  },
  {
    slug: "featherless-ai",
    name: "Featherless AI",
    category: "Hosted Inference Provider",
    website: "https://featherless.ai",
    typicalBilling: "USD monthly flat plans",
    primaryStrength: "Large library of serverless open-source Hugging Face models",
    whySwitchToProRouter:
      "PAYG INR wallet from ₹1 alongside optional monthly combos and access to frontier coding/reasoning models.",
    relatedSlugs: ["chutes", "huggingface", "deepinfra", "venice-ai"],
    popular: true,
  },
  {
    slug: "chutes",
    name: "Chutes",
    category: "Hosted Inference Provider",
    website: "https://chutes.ai",
    typicalBilling: "USD / decentralized compute credits",
    primaryStrength: "Distributed serverless GPU inference for open models",
    whySwitchToProRouter:
      "Simple Razorpay UPI/INR payments from ₹1, multi-provider failover, and predictable developer support.",
    relatedSlugs: ["featherless-ai", "deepinfra", "novita-ai", "openrouter"],
    popular: true,
  },
  {
    slug: "siliconflow",
    name: "SiliconFlow",
    category: "Hosted Inference Provider",
    website: "https://siliconflow.com",
    typicalBilling: "USD / CNY prepaid credits",
    primaryStrength: "High-throughput hosting for DeepSeek, Qwen, and open models",
    whySwitchToProRouter:
      "Direct INR UPI billing from ₹1, 1M daily free tokens on DeepSeek V4.1 Flash & Qwen3.8-27B, and zero FX barriers for Indian developers.",
    relatedSlugs: ["deepinfra", "novita-ai", "fireworks-ai", "aihubmix"],
    popular: true,
  },
  {
    slug: "fireworks-ai",
    name: "Fireworks AI",
    category: "Hosted Inference Provider",
    website: "https://fireworks.ai",
    typicalBilling: "USD pay-as-you-go & dedicated deployments",
    primaryStrength: "Ultra-fast serving of open-weights models and fine-tuning",
    whySwitchToProRouter:
      "One unified API across open and proprietary model families with native INR UPI wallet billing from ₹1.",
    relatedSlugs: ["together-ai", "groq", "deepinfra", "cerebras"],
    popular: true,
  },
  {
    slug: "together-ai",
    name: "Together AI",
    category: "Hosted Inference Provider",
    website: "https://together.ai",
    typicalBilling: "USD credit balance",
    primaryStrength: "Broad open-source model hosting, fine-tuning, and batch APIs",
    whySwitchToProRouter:
      "Eliminates international card requirements with Razorpay UPI top-ups from ₹1 and adds frontier closed-model routing in the same endpoint.",
    relatedSlugs: ["fireworks-ai", "deepinfra", "groq", "novita-ai"],
    popular: true,
  },
  {
    slug: "groq",
    name: "Groq",
    category: "Hosted Inference Provider",
    website: "https://groq.com",
    typicalBilling: "Free rate-limited tier + USD pay-as-you-go",
    primaryStrength: "Extremely fast LPU token generation on supported open models",
    whySwitchToProRouter:
      "Broad model selection beyond LPU-hosted models, 1M daily free tokens, and INR UPI wallet recharge from ₹1.",
    relatedSlugs: ["cerebras", "sambanova", "fireworks-ai", "together-ai"],
    popular: true,
  },
  {
    slug: "cerebras",
    name: "Cerebras",
    category: "Hosted Inference Provider",
    website: "https://cerebras.ai",
    typicalBilling: "Free tier + USD usage-based API",
    primaryStrength: "Wafer-scale high-speed inference on select open models",
    whySwitchToProRouter:
      "Access a wider multi-vendor model catalog with INR UPI billing from ₹1 and multi-provider failover.",
    relatedSlugs: ["groq", "sambanova", "fireworks-ai", "together-ai"],
    popular: true,
  },
  {
    slug: "sambanova",
    name: "SambaNova",
    category: "Hosted Inference Provider",
    website: "https://sambanova.ai",
    typicalBilling: "USD cloud inference billing",
    primaryStrength: "Fast enterprise inference on custom RDU hardware",
    whySwitchToProRouter:
      "Simple ₹1+ INR UPI developer onboarding with unified OpenAI & Anthropic compatibility across multiple labs.",
    relatedSlugs: ["groq", "cerebras", "together-ai", "fireworks-ai"],
  },
  {
    slug: "nebius",
    name: "Nebius Token Factory",
    category: "Hosted Inference Provider",
    website: "https://nebius.com",
    typicalBilling: "USD cloud GPU & token billing",
    primaryStrength: "Dedicated European AI infrastructure hosting open models",
    whySwitchToProRouter:
      "Local INR UPI payments from ₹1, daily free developer tokens, and multi-lab model switching.",
    relatedSlugs: ["deepinfra", "together-ai", "fireworks-ai", "scaleway"],
  },
  {
    slug: "friendliai",
    name: "FriendliAI",
    category: "Hosted Inference Provider",
    website: "https://friendli.ai",
    typicalBilling: "USD serverless / dedicated GPU billing",
    primaryStrength: "Optimized inference engine for open-source LLMs",
    whySwitchToProRouter:
      "Unified multi-provider gateway with native INR UPI billing from ₹1 and zero complex cloud setup.",
    relatedSlugs: ["baseten", "modal", "deepinfra", "together-ai"],
  },
  {
    slug: "hyperbolic",
    name: "Hyperbolic",
    category: "Hosted Inference Provider",
    website: "https://hyperbolic.xyz",
    typicalBilling: "USD / crypto GPU & inference credits",
    primaryStrength: "Affordable open-weights inference and GPU marketplace",
    whySwitchToProRouter:
      "Razorpay INR/UPI checkout from ₹1 plus access to proprietary frontier models behind one API key.",
    relatedSlugs: ["chutes", "deepinfra", "novita-ai", "featherless-ai"],
  },
  {
    slug: "huggingface",
    name: "Hugging Face",
    category: "Hosted Inference Provider",
    website: "https://huggingface.co",
    typicalBilling: "USD Inference Providers credits & PRO plans",
    primaryStrength: "World's largest open model hub with multi-provider routing",
    whySwitchToProRouter:
      "Direct INR UPI billing from ₹1 without international card friction and turnkey coding-agent configs.",
    relatedSlugs: ["openrouter", "featherless-ai", "deepinfra", "together-ai"],
    popular: true,
  },
  {
    slug: "ollama-cloud",
    name: "Ollama Cloud",
    category: "Hosted Inference Provider",
    website: "https://ollama.com",
    typicalBilling: "USD cloud plans alongside free local runtime",
    primaryStrength: "Seamless bridge from local Ollama development to cloud models",
    whySwitchToProRouter:
      "Full OpenAI-compatible cloud routing with INR UPI top-ups from ₹1 and 1M daily free tokens.",
    relatedSlugs: ["openrouter", "deepinfra", "siliconflow", "chutes"],
  },
  {
    slug: "baseten",
    name: "Baseten",
    category: "Hosted Inference Provider",
    website: "https://baseten.co",
    typicalBilling: "USD compute-time billing",
    primaryStrength: "Custom model deployment and high-reliability GPU serving",
    whySwitchToProRouter:
      "Instant token-billed API access with zero GPU deployment overhead and INR UPI payments from ₹1.",
    relatedSlugs: ["modal", "friendliai", "fireworks-ai", "deepinfra"],
  },
  {
    slug: "modal",
    name: "Modal",
    category: "Hosted Inference Provider",
    website: "https://modal.com",
    typicalBilling: "USD serverless compute billing",
    primaryStrength: "Programmable Python serverless GPUs for custom ML workloads",
    whySwitchToProRouter:
      "Ready-to-call LLM endpoints with per-token INR/USD billing starting at ₹1 — no container maintenance required.",
    relatedSlugs: ["baseten", "friendliai", "deepinfra", "together-ai"],
  },
  {
    slug: "cloudflare-workers-ai",
    name: "Cloudflare Workers AI",
    category: "Hosted Inference Provider",
    website: "https://developers.cloudflare.com/workers-ai/",
    typicalBilling: "Neuron-based usage billing on Cloudflare account",
    primaryStrength: "Serverless inference deployed directly on Cloudflare's edge network",
    whySwitchToProRouter:
      "Broader frontier model catalog with standard OpenAI/Anthropic APIs and native INR UPI billing from ₹1.",
    relatedSlugs: ["cloudflare-ai-gateway", "vercel-ai-gateway", "deepinfra", "groq"],
  },
  {
    slug: "sarvam-ai",
    name: "Sarvam AI",
    category: "Hosted Inference Provider",
    website: "https://sarvam.ai",
    typicalBilling: "INR / API credits for Indic models",
    primaryStrength: "Specialized Indian-language AI models and speech capabilities",
    whySwitchToProRouter:
      "Use ProRouter alongside or as an alternative when you need broad multi-lab coding, reasoning, and global frontier models with ₹1+ INR UPI billing.",
    relatedSlugs: ["openrouter", "siliconflow", "deepinfra", "aihubmix"],
    popular: true,
  },

  // --- Direct AI Labs & Enterprise Clouds ---
  {
    slug: "openai",
    name: "OpenAI",
    category: "Direct AI Lab / Cloud",
    website: "https://openai.com",
    typicalBilling: "USD international credit card billing (minimum top-ups apply)",
    primaryStrength: "First-party access to GPT and reasoning model families",
    whySwitchToProRouter:
      "No international card required — pay in INR via UPI from ₹1 and access multiple model labs through one OpenAI SDK key.",
    relatedSlugs: ["anthropic", "google-vertex", "openrouter", "azure"],
    popular: true,
  },
  {
    slug: "anthropic",
    name: "Anthropic",
    category: "Direct AI Lab / Cloud",
    website: "https://anthropic.com",
    typicalBilling: "USD international credit card billing",
    primaryStrength: "First-party Claude API and Messages protocol",
    whySwitchToProRouter:
      "Includes Anthropic `/v1/messages` compatibility for Claude Code CLI plus INR UPI billing from ₹1 and multi-model fallback.",
    relatedSlugs: ["openai", "google-vertex", "openrouter", "amazon-bedrock"],
    popular: true,
  },
  {
    slug: "google-vertex",
    name: "Google Vertex AI",
    category: "Direct AI Lab / Cloud",
    website: "https://cloud.google.com/vertex-ai",
    typicalBilling: "GCP cloud billing account & IAM setup",
    primaryStrength: "Enterprise GCP governance, SLAs, and regional hosting",
    whySwitchToProRouter:
      "Skip complex IAM/GCP billing setup — get a working API key in seconds with ₹1+ UPI top-ups and OpenAI/Anthropic compatibility.",
    relatedSlugs: ["amazon-bedrock", "azure", "databricks", "openrouter"],
  },
  {
    slug: "amazon-bedrock",
    name: "Amazon Bedrock",
    category: "Direct AI Lab / Cloud",
    website: "https://aws.amazon.com/bedrock/",
    typicalBilling: "AWS account billing & enterprise IAM",
    primaryStrength: "Enterprise AWS security, VPC integration, and multi-model hosting",
    whySwitchToProRouter:
      "Zero AWS IAM overhead for startups, indie builders, and students — recharge from ₹1 via Razorpay UPI.",
    relatedSlugs: ["azure", "google-vertex", "databricks", "openrouter"],
  },
  {
    slug: "azure",
    name: "Azure AI Foundry",
    category: "Direct AI Lab / Cloud",
    website: "https://azure.microsoft.com",
    typicalBilling: "Azure enterprise subscription billing",
    primaryStrength: "Enterprise Microsoft compliance and regional deployments",
    whySwitchToProRouter:
      "Instant developer access without enterprise Azure approvals, paired with INR UPI billing from ₹1.",
    relatedSlugs: ["amazon-bedrock", "google-vertex", "databricks", "openai"],
  },
  {
    slug: "nvidia",
    name: "NVIDIA Build API",
    category: "Direct AI Lab / Cloud",
    website: "https://build.nvidia.com",
    typicalBilling: "Developer credits & enterprise NIM licensing",
    primaryStrength: "Optimized NIM endpoints for Nemotron and open models",
    whySwitchToProRouter:
      "Single unified wallet spanning multiple labs and open models with INR UPI payments from ₹1.",
    relatedSlugs: ["groq", "fireworks-ai", "together-ai", "openrouter"],
  },
  {
    slug: "cohere",
    name: "Cohere",
    category: "Direct AI Lab / Cloud",
    website: "https://cohere.com",
    typicalBilling: "USD API billing & enterprise contracts",
    primaryStrength: "Enterprise RAG, embeddings, rerank, and Command models",
    whySwitchToProRouter:
      "Broad general-purpose LLM routing with INR UPI billing from ₹1 and standard OpenAI SDK compatibility.",
    relatedSlugs: ["openai", "mistral", "openrouter", "eden-ai"],
  },
  {
    slug: "mistral",
    name: "Mistral AI",
    category: "Direct AI Lab / Cloud",
    website: "https://mistral.ai",
    typicalBilling: "EUR / USD API billing",
    primaryStrength: "First-party Mistral foundation and coding models",
    whySwitchToProRouter:
      "Combine Mistral-class and other frontier models behind one INR/UPI wallet starting from ₹1.",
    relatedSlugs: ["openai", "anthropic", "openrouter", "scaleway"],
  },
  {
    slug: "databricks",
    name: "Databricks Model Serving",
    category: "Direct AI Lab / Cloud",
    website: "https://databricks.com",
    typicalBilling: "Enterprise DBU cloud billing",
    primaryStrength: "Tight integration with Lakehouse data pipelines",
    whySwitchToProRouter:
      "Lightweight developer API gateway with transparent per-token INR/USD billing starting at ₹1.",
    relatedSlugs: ["amazon-bedrock", "azure", "google-vertex", "openrouter"],
  },
  {
    slug: "scaleway",
    name: "Scaleway Generative APIs",
    category: "Hosted Inference Provider",
    website: "https://scaleway.com",
    typicalBilling: "EUR European cloud billing",
    primaryStrength: "EU-hosted open-weights LLM APIs",
    whySwitchToProRouter:
      "India-native INR UPI billing from ₹1 and broader multi-provider routing.",
    relatedSlugs: ["cortecs", "nebius", "deepinfra", "openrouter"],
  },
  {
    slug: "doubleword",
    name: "Doubleword",
    category: "Hosted Inference Provider",
    website: "https://doubleword.ai",
    typicalBilling: "USD batch/inference billing",
    primaryStrength: "Cost-efficient open-weights inference",
    whySwitchToProRouter:
      "Instant INR UPI prepaid wallet from ₹1 with daily free developer tokens and live streaming.",
    relatedSlugs: ["deepinfra", "novita-ai", "siliconflow", "openrouter"],
  },
  {
    slug: "gmicloud",
    name: "GMI Cloud",
    category: "Hosted Inference Provider",
    website: "https://gmicloud.ai",
    typicalBilling: "USD GPU & inference billing",
    primaryStrength: "Cloud GPU cluster and inference serving",
    whySwitchToProRouter:
      "Developer-ready unified API key with native INR UPI payments from ₹1.",
    relatedSlugs: ["nebius", "novita-ai", "deepinfra", "fireworks-ai"],
  },
];

export function getAlternativeBySlug(slug: string): AlternativeProvider | undefined {
  return ALTERNATIVE_PROVIDERS.find((p) => p.slug === slug.toLowerCase());
}

export function getPopularAlternatives(): AlternativeProvider[] {
  return ALTERNATIVE_PROVIDERS.filter((p) => p.popular);
}
