import type { ModelSummary } from "./server-api";

export interface DeveloperBrand {
  label: string;
  short: string;
  badgeClass: string;
  summary: string;
}

export function getDeveloperBrand(m: Pick<ModelSummary, "slug" | "canonicalModelId" | "name">): DeveloperBrand {
  const hay = `${m.slug} ${m.canonicalModelId || ""} ${m.name}`.toLowerCase();
  if (hay.includes("deepseek")) {
    return {
      label: "DeepSeek",
      short: "DS",
      badgeClass: "border-sky-500/35 bg-sky-500/12 text-sky-500",
      summary: "Reasoning, agentic coding, and long-context DeepSeek models.",
    };
  }
  if (hay.includes("claude") || hay.includes("anthropic")) {
    return {
      label: "Anthropic",
      short: "AN",
      badgeClass: "border-amber-500/35 bg-amber-500/12 text-amber-500",
      summary: "Claude frontier coding, analysis, and multimodal assistant models.",
    };
  }
  if (hay.includes("gpt-") || hay.includes("openai")) {
    return {
      label: "OpenAI",
      short: "OA",
      badgeClass: "border-emerald-500/35 bg-emerald-500/12 text-emerald-500",
      summary: "OpenAI GPT-series and open-weight reasoning & tool models.",
    };
  }
  if (hay.includes("gemini") || hay.includes("gemma") || hay.includes("google")) {
    return {
      label: "Google",
      short: "GG",
      badgeClass: "border-blue-500/35 bg-blue-500/12 text-blue-500",
      summary: "Gemini and Gemma multimodal, vision, and general intelligence models.",
    };
  }
  if (hay.includes("qwen") || hay.includes("qwq") || hay.includes("alibaba")) {
    return {
      label: "Qwen",
      short: "QW",
      badgeClass: "border-indigo-500/35 bg-indigo-500/12 text-indigo-500",
      summary: "Qwen general, coding, vision-language, and MoE reasoning models.",
    };
  }
  if (hay.includes("glm") || hay.includes("zai") || hay.includes("z-ai")) {
    return {
      label: "Z.ai",
      short: "Z",
      badgeClass: "border-cyan-500/35 bg-cyan-500/12 text-cyan-500",
      summary: "GLM series coding, bilingual chat, and fast reasoning models.",
    };
  }
  if (hay.includes("kimi") || hay.includes("moonshot")) {
    return {
      label: "Moonshot",
      short: "KM",
      badgeClass: "border-violet-500/35 bg-violet-500/12 text-violet-500",
      summary: "Kimi long-context reasoning, coding, and agentic models.",
    };
  }
  if (hay.includes("minimax")) {
    return {
      label: "MiniMax",
      short: "MM",
      badgeClass: "border-rose-500/35 bg-rose-500/12 text-rose-500",
      summary: "MiniMax long-context workflow, coding, and low-latency flash models.",
    };
  }
  if (hay.includes("nemotron") || hay.includes("nvidia")) {
    return {
      label: "NVIDIA",
      short: "NV",
      badgeClass: "border-lime-500/35 bg-lime-500/12 text-lime-500",
      summary: "Nemotron vision-language, omni, and high-throughput MoE models.",
    };
  }
  if (hay.includes("muse-ember")) {
    return {
      label: "ProRouter",
      short: "PR",
      badgeClass: "border-accent/35 bg-accent/12 text-accent",
      summary: "ProRouter-hosted long-context reasoning and vision model.",
    };
  }
  if (hay.includes("llama") || hay.includes("muse") || hay.includes("meta")) {
    return {
      label: "Meta",
      short: "MT",
      badgeClass: "border-sky-500/35 bg-sky-500/12 text-sky-500",
      summary: "Llama and Muse open-weight instruction and multimodal models.",
    };
  }
  if (hay.includes("mistral") || hay.includes("devstral") || hay.includes("leanstral") || hay.includes("dolphin")) {
    return {
      label: "Mistral",
      short: "MS",
      badgeClass: "border-orange-500/35 bg-orange-500/12 text-orange-500",
      summary: "Mistral multilingual, coding, and general enterprise models.",
    };
  }
  if (hay.includes("mimo") || hay.includes("xiaomi")) {
    return {
      label: "MiMo",
      short: "MI",
      badgeClass: "border-fuchsia-500/35 bg-fuchsia-500/12 text-fuchsia-500",
      summary: "MiMo reinforcement-learned reasoning and compact flash models.",
    };
  }
  if (hay.includes("step")) {
    return {
      label: "StepFun",
      short: "SF",
      badgeClass: "border-teal-500/35 bg-teal-500/12 text-teal-500",
      summary: "StepFun multimodal vision and screenshot-to-code models.",
    };
  }
  if (hay.includes("granite") || hay.includes("ibm")) {
    return {
      label: "IBM",
      short: "IB",
      badgeClass: "border-blue-500/35 bg-blue-500/12 text-blue-500",
      summary: "IBM Granite enterprise reasoning and tool-calling models.",
    };
  }
  if (hay.includes("phi-") || hay.includes("microsoft")) {
    return {
      label: "Microsoft",
      short: "MC",
      badgeClass: "border-cyan-500/35 bg-cyan-500/12 text-cyan-500",
      summary: "Microsoft Phi compact reasoning and instruction models.",
    };
  }
  if (hay.includes("cohere") || hay.includes("north-mini")) {
    return {
      label: "Cohere",
      short: "CH",
      badgeClass: "border-emerald-500/35 bg-emerald-500/12 text-emerald-500",
      summary: "Cohere coding and long-context MoE foundation models.",
    };
  }
  if (hay.includes("grok") || hay.includes("x-ai")) {
    return {
      label: "xAI",
      short: "XA",
      badgeClass: "border-zinc-500/35 bg-zinc-500/12 text-fg",
      summary: "xAI Grok flagship reasoning, coding, and agentic models.",
    };
  }
  if (hay.includes("amazon") || hay.includes("nova-")) {
    return {
      label: "Amazon",
      short: "AM",
      badgeClass: "border-amber-500/35 bg-amber-500/12 text-amber-500",
      summary: "Amazon Nova multimodal, web, and frontier enterprise models.",
    };
  }
  if (hay.includes("perplexity") || hay.includes("sonar")) {
    return {
      label: "Perplexity",
      short: "PX",
      badgeClass: "border-teal-500/35 bg-teal-500/12 text-teal-500",
      summary: "Perplexity Sonar grounded search and research models.",
    };
  }
  if (hay.includes("tencent") || hay.includes("hy4") || hay.includes("hunyuan")) {
    return {
      label: "Tencent",
      short: "TC",
      badgeClass: "border-sky-500/35 bg-sky-500/12 text-sky-500",
      summary: "Tencent Hy4 multimodal and enterprise reasoning models.",
    };
  }
  if (hay.includes("baidu") || hay.includes("ernie")) {
    return {
      label: "Baidu",
      short: "BD",
      badgeClass: "border-blue-500/35 bg-blue-500/12 text-blue-500",
      summary: "Baidu ERNIE reasoning, multimodal, and high-throughput models.",
    };
  }
  return {
    label: "ProRouter",
    short: "PR",
    badgeClass: "border-accent/35 bg-accent/12 text-accent",
    summary: "Community and specialized instruction, OCR, and reasoning models.",
  };
}
