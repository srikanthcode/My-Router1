import { resolveGrexlabsPrimaryModel } from "./grexlabs-fallback.js";

export const ROUTEWAY_DEFAULT_BASE_URL = "https://api.routeway.ai/v1";

export type RoutewayRawTuple = readonly [
  upstreamId: string,
  displayName: string,
  family: string,
  contextWindow: number,
  maxOutputTokens: number,
  inputPaisePer1M: number,
  outputPaisePer1M: number,
  tags: string,
  description: string,
];

export const ROUTEWAY_RAW_MODELS: readonly RoutewayRawTuple[] = [
  [
    "minimax-m4",
    "MiniMax M4",
    "MiniMax",
    512000,
    65536,
    7760,
    30070,
    "rvts",
    "MiniMax flagship natively multimodal model for long-horizon coding and agentic tasks"
  ],
  [
    "kimi-k3.1-pro-cybersecurity",
    "Kimi K3.1 Pro Cybersecurity",
    "Moonshot",
    1048576,
    65536,
    29100,
    145500,
    "rvts",
    "High-capability Kimi K3.1 Pro variant optimized for cybersecurity research and technical workflows. Strong performance on vulnerability analysis, secure code review, threat modeling, red-team simulation, log triage, and large-context security tasks. Support..."
  ],
  [
    "kimi-k3.1-pro",
    "Kimi K3.1 Pro",
    "Moonshot",
    1048576,
    65536,
    19400,
    97000,
    "rvtsc",
    "Kimi K3.1 Pro is Moonshot AI's most capable 3T-class open-weight model to date, a post-trained version of Kimi K3 with a 1M-token context window. It delivers substantial gains in coding, 3D creation, financial research, and agentic workflows."
  ],
  [
    "mercury-3",
    "Mercury 3",
    "Inception",
    1000000,
    65536,
    970,
    3395,
    "rtsc",
    "Mercury 3 is Inception's diffusion-based reasoning language model, built for very high token throughput (around 1,000 tokens per second) with a 1M-token context window."
  ],
  [
    "minimax-m3.1-flash",
    "MiniMax M3.1 Flash",
    "MiniMax",
    1048576,
    65536,
    1455,
    5820,
    "rvtsc",
    "MiniMax M3.1 Flash is a fast M3-generation model for coding, agent workflows, and multimodal understanding of text, image, and video inputs, with adjustable reasoning effort and a 1M-token context window."
  ],
  [
    "deepseek-v4.1-flash-1017-fast",
    "DeepSeek V4.1 Flash 1017 Fast",
    "DeepSeek",
    1048576,
    65536,
    4559,
    18333,
    "rvtsc",
    "DeepSeek V4.1 Flash 1017 Fast is a speed-optimized variant of DeepSeek V4.1 Flash with native multimodal visual understanding and a 1M-token context window. Output speed can reach up to 300 tokens per second."
  ],
  [
    "gemma-4-26b-a4b-it-chimerax:free",
    "Gemma 4 26b A4b It Chimerax (Free)",
    "Google",
    62000,
    62000,
    0,
    0,
    "rvts",
    "Gemma 4 26b A4b It Chimerax is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-darksoul:free",
    "Gemma 4 26b A4b It Darksoul (Free)",
    "Google",
    62000,
    62000,
    0,
    0,
    "rvts",
    "Gemma 4 26b A4b It Darksoul is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-luminous:free",
    "Gemma 4 26b A4b It Luminous (Free)",
    "Google",
    62000,
    62000,
    0,
    0,
    "rvts",
    "Gemma 4 26b A4b It Luminous is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-moonlight:free",
    "Gemma 4 26b A4b It Moonlight (Free)",
    "Google",
    62000,
    62000,
    0,
    0,
    "rvts",
    "Gemma 4 26b A4b It Moonlight is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-musica:free",
    "Gemma 4 26b A4b It Musica (Free)",
    "Google",
    62000,
    62000,
    0,
    0,
    "rvts",
    "Gemma 4 26b A4b It Musica is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "mimo-v2.6-flash",
    "MiMo V2.6 Flash",
    "Xiaomi",
    1048576,
    65536,
    1358,
    2716,
    "rvtsc",
    "MiMo V2.6 Flash is Xiaomi's multimodal mixture-of-experts model optimized for efficient agentic and long-context workflows."
  ],
  [
    "mimo-v2.6-pro",
    "MiMo V2.6 Pro",
    "Xiaomi",
    1048576,
    65536,
    4220,
    8439,
    "rvtsc",
    "MiMo V2.6 Pro is Xiaomi's flagship multimodal foundation model for demanding coding and long-horizon agentic tasks."
  ],
  [
    "mimo-v2.6-pro-ultraspeed",
    "MiMo V2.6 Pro UltraSpeed",
    "Xiaomi",
    1048576,
    65536,
    42195,
    84390,
    "rvtsc",
    "MiMo V2.6 Pro UltraSpeed uses Xiaomi's MiMo V2.6 Pro checkpoint with a speed-focused serving mode, delivering similar quality at substantially higher output speed."
  ],
  [
    "qwen3.8-27b-cybersecurity",
    "Qwen 3.8 27B Cybersecurity",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rvtsc",
    "A multimodal model for defensive cybersecurity workflows, including secure-code review, vulnerability triage, threat analysis, and authorized testing. Content moderation may apply."
  ],
  [
    "glm-5.3-flash-cybersecurity",
    "GLM 5.3 Flash Cybersecurity",
    "Zhipu AI",
    1000000,
    65536,
    1455,
    4850,
    "rvtsc",
    "A fast reasoning model for defensive security operations, secure-code review, incident analysis, and authorized cybersecurity research. Content moderation may apply."
  ],
  [
    "abliterated-model-large-v2",
    "Abliterated Model Large V2",
    "Open Weights",
    1000000,
    65536,
    50925,
    50925,
    "rts",
    "Abliteration.ai's default unrestricted large text reasoning model is derived from GLM-5.3 and weight-modified to reduce refusals compared with the base model. It is intended for harder reasoning and evaluation workloads"
  ],
  [
    "mercury-2.5-preview",
    "Mercury 2.5 Preview",
    "Inception",
    260096,
    65536,
    388,
    1455,
    "rtsc",
    "Mercury 2.5 Preview is a fast diffusion-based reasoning model, delivering 1,000+ tokens/sec with a 260K context window. Best suited for coding, agents, and latency-sensitive workloads."
  ],
  [
    "glm-5.3-flash-uncensored",
    "GLM 5.3 Flash Uncensored",
    "Zhipu AI",
    262144,
    65536,
    1940,
    7760,
    "rvtsc",
    "GLM-5.3-Flash-Uncensored is a community fine-tune available through the Routeway API, designed for general-purpose text generation, instruction following, and conversational workloads. Use of this model remains subject to Routeway's Acceptable Use Policy an..."
  ],
  [
    "deepseek-v4-flash-vision-exp",
    "DeepSeek V4 Flash Vision Exp",
    "DeepSeek",
    1048576,
    65536,
    2231,
    6499,
    "rvtsc",
    "DeepSeek V4 Flash Vision Exp is an experimental multimodal release extending the high-throughput DeepSeek V4 Flash MoE architecture with advanced visual understanding, chart reading, OCR, and vision-dependent agent workflows."
  ],
  [
    "qwen3.8-27b",
    "Qwen3.8 27B",
    "Qwen",
    262144,
    65536,
    3880,
    29100,
    "rvtsc",
    "Qwen3.8 27B is an open-weight, dense multimodal model from Alibaba's Qwen team, designed for advanced agentic coding, deep reasoning, and long-context multimodal intelligence with flexible thinking controls."
  ],
  [
    "qwen3.8-27b-uncensored",
    "Qwen3.8 27B Uncensored",
    "Qwen",
    131072,
    65536,
    9700,
    29100,
    "rvts",
    "Qwen3.8 27B Uncensored is a community fine-tune available through the Routeway API, designed for general-purpose text generation, instruction following, reasoning, and coding. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms o..."
  ],
  [
    "qwen3.8-27b-antislop",
    "Qwen 3.8 27B Antislop",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rvts",
    "Qwen 3.8 27B Antislop is a community fine-tune for general-purpose chat, reasoning, and tool use."
  ],
  [
    "apex-flash-1",
    "Apex Flash 1",
    "Cantina",
    262144,
    65536,
    1649,
    5626,
    "rvtsc",
    "Apex Flash 1 is Cantina Security's security-focused fine-tune of GLM 5.3 Flash for code investigation, reasoning, and tool use."
  ],
  [
    "apex-flash-1-abliterated",
    "Apex Flash 1 Abliterated",
    "Cantina",
    262144,
    65536,
    1649,
    5626,
    "rvtsc",
    "Apex Flash 1 Abliterated is an experimental derivative of Cantina Security's Apex Flash 1 with modified refusal behavior."
  ],
  [
    "qwen3.8-27b-darkidol",
    "Qwen 3.8 27B DarkIdol",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rvts",
    "Qwen 3.8 27B DarkIdol is a community fine-tune for general-purpose chat, reasoning, and tool use."
  ],
  [
    "qwen3.8-27b-fimi",
    "Qwen 3.8 27B Fimi",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rvts",
    "Qwen 3.8 27B Fimi is a community fine-tune for general-purpose chat, reasoning, and tool use."
  ],
  [
    "qwen3.8-27b-kimiko",
    "Qwen 3.8 27B Kimiko",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rvts",
    "Qwen 3.8 27B Kimiko is a community fine-tune for general-purpose chat, reasoning, and tool use."
  ],
  [
    "qwen3.8-27b-novelist",
    "Qwen 3.8 27B Novelist",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rvts",
    "Qwen 3.8 27B Novelist is a community fine-tune for general-purpose chat, reasoning, and tool use."
  ],
  [
    "qwen3.8-27b-synthia",
    "Qwen 3.8 27B Synthia",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rts",
    "Qwen 3.8 27B Synthia is a text-only community fine-tune for general-purpose chat, reasoning, and tool use."
  ],
  [
    "gemma-4-31b-meromero-v2",
    "Gemma 4 31B MeroMero v2",
    "Google",
    131072,
    65536,
    970,
    4268,
    "vts",
    "Gemma 4 31B MeroMero v2 is an open-weight multimodal mixture-of-experts model tuned for fewer refusals across chat, coding, tool use, and long-context work."
  ],
  [
    "glm-5.3",
    "GLM 5.3",
    "Zhipu AI",
    1000000,
    65536,
    13580,
    42680,
    "rtsc",
    "GLM-5.3 is Z.ai's flagship model for long-horizon autonomous coding and engineering workflows. Built on extensive post-training, it delivers state-of-the-art agentic performance, complex software engineering capabilities, and emergent cybersecurity vulnerab..."
  ],
  [
    "glm-5.3-flash",
    "GLM 5.3 Flash",
    "Zhipu AI",
    1000000,
    65536,
    1164,
    3880,
    "rvtsc",
    "GLM-5.3-Flash is a native multimodal model from Z.ai, optimized for efficient coding and long-horizon agent tasks. Built on a 320B-parameter MoE architecture with 18B active parameters, it supports text, image, and video input with a hybrid sparse and linea..."
  ],
  [
    "nemotron-3.5-lightning",
    "Nemotron 3.5 Lightning",
    "NVIDIA",
    1000000,
    65536,
    970,
    1940,
    "rtsc",
    "Nemotron 3.5 Lightning is NVIDIA's open-weights 30B parameter hybrid Mamba-Transformer Mixture-of-Experts model (3B active parameters per token) optimized for high-throughput, low-latency agentic workflows and coding."
  ],
  [
    "deepseek-v4-pro-0813",
    "DeepSeek V4 Pro 0813",
    "DeepSeek",
    1000000,
    65536,
    12610,
    24250,
    "rts",
    "DeepSeek V4 Pro 0813 is a large-scale mixture-of-experts model from DeepSeek. T"
  ],
  [
    "aion-3.0",
    "Aion 3.0",
    "Aion Labs",
    131072,
    65536,
    29100,
    58200,
    "rts",
    "Aion 3.0 is a multi-model system built on the GLM family of models. It employs a collaborative generation process in which multiple specialized models contribute to each response, producing stronger narrative structure, more compelling tension and conflict,..."
  ],
  [
    "muse-glimmer-30b",
    "Muse Glimmer 30B",
    "Meta",
    131072,
    65536,
    2910,
    11640,
    "rvts",
    "Muse Glimmer 30B is a dense, open-weight multimodal model from Meta Superintelligence Labs, distilled from Muse Spark and optimized for autonomous agents on consumer hardware"
  ],
  [
    "seed-2.0-code",
    "Seed 2.0 Code",
    "ByteDance",
    262144,
    65536,
    4850,
    29100,
    "rvtsc",
    "A coding model optimized for real-world development environments"
  ],
  [
    "muse-spark-1.2",
    "Muse Spark 1.2",
    "Meta",
    1000000,
    65536,
    12125,
    41225,
    "rvts",
    "Muse Spark 1.2 is a reasoning model from Meta, designed for complex agentic tasks."
  ],
  [
    "aion-3.0-mini",
    "Aion 3.0 Mini",
    "Aion Labs",
    131072,
    65536,
    6790,
    13580,
    "rts",
    "Aion 3.0 Mini is a multi-model system built on the DeepSeek family of models. It employs a collaborative generation process in which multiple specialized models contribute to each response, producing stronger narrative structure, more compelling tension and..."
  ],
  [
    "gemma-4-31b-novelist",
    "Gemma 4 31B Novelist",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Gemma 4 31B Novelist is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-styletune",
    "Gemma 4 31B StyleTune",
    "Google",
    262144,
    65536,
    2716,
    2716,
    "rvs",
    "Gemma 4 31B StyleTune is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-agares-v1",
    "Gemma 4 31B Agares v1",
    "Google",
    262144,
    65536,
    2716,
    2716,
    "rvs",
    "Gemma 4 31B Agares v1 is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-animus-v14.1",
    "Gemma 4 31B Animus V14.1",
    "Google",
    262144,
    65536,
    2716,
    2716,
    "rvs",
    "Gemma 4 31B Animus V14.1 is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-assguard",
    "Gemma 4 31B AssGuard",
    "Google",
    262144,
    65536,
    2716,
    2716,
    "rvs",
    "Gemma 4 31B AssGuard is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-dark-gemistry",
    "Gemma 4 31B Dark Gemistry",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Gemma 4 31B Dark Gemistry is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-gembrain-x-core",
    "Gemma 4 31B Gembrain X Core",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Gemma 4 31B Gembrain X Core is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-isometry-rp",
    "Gemma 4 31B Isometry RP",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Gemma 4 31B Isometry RP is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-fabled",
    "Gemma 4 31B Fabled",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Gemma 4 31B Fabled is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "qwen3.8-max",
    "Qwen3.8 Max",
    "Qwen",
    1000000,
    65536,
    19400,
    58200,
    "rvtsc",
    "Qwen3.8 Max is Alibaba's flagship Qwen model with major improvements in coding, data analysis, full-stack development, and productivity. It supports thinking mode, multimodal inputs, and structured outputs."
  ],
  [
    "doubao-seed-character",
    "Doubao Seed Character",
    "ByteDance",
    128000,
    65536,
    1164,
    2910,
    "rvts",
    "ByteDance's character-focused Doubao Seed model for general-purpose text generation, instruction following, and multimodal conversational tasks. It supports text and image input with a 128k context window. Use of this model remains subject to Routeway's Acc..."
  ],
  [
    "inkling",
    "Inkling",
    "Thinking Machines",
    1000000,
    65536,
    9700,
    39285,
    "rvtsc",
    "Inkling is Thinking Machines Labâs first open-weights AI model (Apache 2.0, July 2026), a ~975B-parameter Mixture-of-Experts with ~41B active parameters that natively handles text, image, and audio inputs with up to 1M-token context."
  ],
  [
    "kimi-k3",
    "Kimi K3",
    "Moonshot",
    1000000,
    65536,
    29100,
    145500,
    "rvtsc",
    "Kimi K3 is a 2.8T parameter open-weight multimodal reasoning model from Moonshot AI. It is suited for complex coding, knowledge work, and long-horizon agentic workflows, and is particularly strong at navigating large repositories, using tools, debugging, an..."
  ],
  [
    "muse-spark-1.1",
    "Muse Spark 1.1",
    "Meta",
    1000000,
    65536,
    12125,
    41225,
    "rtsc",
    "Meta's latest multimodal reasoning model from Meta Superintelligence Labs (released July 9, 2026). It excels at agentic tasks, tool/computer use, coding, and multimodal understanding, with strong gains in multi-agent orchestration and a 1M token context win..."
  ],
  [
    "hy3",
    "Hy3",
    "Tencent",
    262144,
    65536,
    970,
    5820,
    "rtsc",
    "Hy3 is Tencent's 295B-parameter Mixture-of-Experts model with 21B active parameters, native 256K context, and configurable reasoning modes. It is built for coding, long-context comprehension, multi-turn dialogue, and agentic task execution with a focus on h..."
  ],
  [
    "fugu-ultra",
    "Fugu Ultra",
    "Sakana AI",
    1000000,
    65536,
    48500,
    291000,
    "rvtsc",
    "Fugu Ultra is the higher-performance model in Sakana AI's Fugu family. Rather than a single monolithic model, Fugu is a learned multi-agent orchestration system: a language model trained to route tasks across a swappable pool of underlying models and to rec..."
  ],
  [
    "north-mini-code",
    "North Mini Code 1.0",
    "Cohere",
    256000,
    65536,
    1940,
    7760,
    "rtsc",
    "North Mini Code is an open weights research release of a 30B-A3B parameter model optimized for code generation, agentic software engineering, and terminal tasks."
  ],
  [
    "glm-5.2",
    "GLM 5.2",
    "Zhipu AI",
    1000000,
    65536,
    13580,
    42680,
    "rtsc",
    "GLM-5.2 is Z.AI's flagship model for long-horizon autonomous coding and engineering workflows. It is built to plan, execute, iterate, and optimize complex development tasks over extended runs"
  ],
  [
    "kimi-k2.7-code",
    "Kimi K2.7 Code",
    "Moonshot",
    262144,
    65536,
    9215,
    38800,
    "rvtsc",
    "Kimi K2.7 Code is Moonshot AI's coding-focused agentic model built for long-horizon software engineering workflows. It supports native image input, tool calling, and forced thinking mode."
  ],
  [
    "nemotron-3-ultra-550b-a55b",
    "Nemotron 3 Ultra 550B",
    "NVIDIA",
    1000000,
    65536,
    4850,
    24250,
    "rts",
    "Nemotron-3 Ultra 550B-A55B is NVIDIA's largest open LLM yet, featuring 550B total parameters with 55B active parameters per token using a Mixture-of-Experts architecture. It's specifically built for long-running agentic AI workflows, supporting up to 1M tok..."
  ],
  [
    "qwen3.7-plus",
    "Qwen 3.7 Plus",
    "Qwen",
    991808,
    65536,
    4074,
    16296,
    "rvtsc",
    "Qwen3.7 Plus is Alibaba's cost-effective Qwen 3.7 multimodal agent model for coding, tool use, productivity workflows, visual understanding"
  ],
  [
    "minimax-m3",
    "MiniMax M3",
    "MiniMax",
    512000,
    65536,
    3104,
    12222,
    "rvts",
    "MiniMax M3 is an open-weights frontier model built for coding, agent workflows, and multimodal understanding."
  ],
  [
    "step-3.7-flash",
    "Step 3.7 Flash",
    "StepFun",
    256000,
    65536,
    1940,
    11155,
    "rvtsc",
    "Step 3.7 Flash is StepFun's high-efficiency multimodal MoE model for agentic coding, long-context work, tool use, and native image/video understanding."
  ],
  [
    "sarvam-30b",
    "Sarvam 30B",
    "Sarvam",
    64000,
    64000,
    291,
    1067,
    "rts",
    "Sarvam 30B is a 30B parameter chat completion model from Sarvam AI with multilingual support, streaming, tool calling, reasoning controls, and a 64k context window."
  ],
  [
    "sarvam-105b",
    "Sarvam 105B",
    "Sarvam",
    128000,
    65536,
    485,
    1746,
    "rts",
    "Sarvam 105B is a 105B parameter chat completion model from Sarvam AI with multilingual support, streaming, tool calling, reasoning controls, and a 128k context window."
  ],
  [
    "qwen3.7-max",
    "Qwen 3.7 Max",
    "Qwen",
    1000000,
    65536,
    23086,
    69161,
    "rvtsc",
    "Qwen3.7 Max is Alibaba's latest flagship Qwen model for agentic coding, office automation, and long-running tool workflows."
  ],
  [
    "gemma-4-31b-queen",
    "Gemma 4 31B Queen",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Finetune for commanding character voices, expressive dialogue, and multimodal chat"
  ],
  [
    "gemma-4-31b-garnet-v2",
    "Gemma 4 31B Garnet V2",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Community fine-tune available through the Routeway API for general-purpose text generation, instruction following, and multimodal interaction. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-darkidol",
    "Gemma 4 31B DarkIdol",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Community fine-tune available through the Routeway API for general-purpose text generation, instruction following, and multimodal interaction. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-meromero",
    "Gemma 4 31B MeroMero",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Community fine-tune available through the Routeway API for general-purpose text generation, instruction following, and multimodal interaction. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-cognitive-unshackled",
    "Gemma 4 31B Cognitive Unshackled",
    "Google",
    262144,
    65536,
    2716,
    2716,
    "rvs",
    "Finetune for open-ended reasoning, character chat, and multimodal creative work."
  ],
  [
    "ernie-5.1",
    "ERNIE 5.1",
    "Baidu",
    119000,
    65536,
    6499,
    26190,
    "rvts",
    "ERNIE 5.1 is Baidu's latest Wenxin model, with broad upgrades to agentic workflows, knowledge, reasoning, deep search, and multimodal understanding"
  ],
  [
    "granite-4.1-8b",
    "Granite 4.1 8B",
    "IBM",
    262144,
    65536,
    388,
    873,
    "rvts",
    "IBM's Granite 4.1 8B is a dense, decoder-only 8-billion-parameter instruction model built for enterprise text workflows, including tool calling, retrieval-augmented generation, code generation with fill-in-the-middle support, summarization, classification,..."
  ],
  [
    "deepseek-v4-pro",
    "DeepSeek V4 Pro",
    "DeepSeek",
    1048576,
    65536,
    15229,
    30361,
    "rtsc",
    "DeepSeek V4 Pro is a large-scale Mixture-of-Experts model from DeepSeek with a 1M-token context window, built for advanced reasoning, coding, long-horizon agent workflows, knowledge, math, and software engineering tasks."
  ],
  [
    "deepseek-v4.1-flash",
    "DeepSeek V4.1 Flash",
    "DeepSeek",
    1048576,
    65536,
    1455,
    5820,
    "rvtsc",
    "DeepSeek V4.1 Flash improves text and agent performance and adds native multimodal visual understanding, with a 1M-token context window for reasoning and tool-driven workflows."
  ],
  [
    "deepseek-v4-flash",
    "DeepSeek V4 Flash",
    "DeepSeek",
    1048576,
    65536,
    1164,
    2425,
    "rtsc",
    "DeepSeek V4 Flash is an efficiency-optimized Mixture-of-Experts model from DeepSeek with a 1M-token context window, built for fast inference, high-throughput workloads, reasoning, coding, and agent workflows."
  ],
  [
    "deepseek-v4-flash-0731",
    "DeepSeek V4 Flash 0731",
    "DeepSeek",
    1048576,
    65536,
    679,
    1455,
    "rtsc",
    "DeepSeek V4 Flash 0731 is a sparse mixture-of-experts model from DeepSeek, with 13B active parameters out of 284B total. This re-post-trained revision is suited for coding, reasoning, and agent workflows."
  ],
  [
    "qwen3.6-27b",
    "Qwen3.6 27B",
    "Qwen",
    260096,
    65536,
    5238,
    31428,
    "rvts",
    "Qwen3.6â27B is a dense multimodal large language model from Qwen team, optimized for agentic coding and general reasoning tasks. It excels on codeâagent benchmarks and supports longâcontext interactions, making it suitable for complex programming and..."
  ],
  [
    "qwen3.6-flash",
    "Qwen3.6 Flash",
    "Qwen",
    991808,
    65536,
    1746,
    10088,
    "rvts",
    "Qwen3.6 Flash is Alibaba's fast native vision-language model in the Qwen 3.6 family. It improves over 3.5 Flash with stronger coding/agent performance and better spatial intelligence, including object localization and detection."
  ],
  [
    "qwen3.6-35b-a3b",
    "Qwen3.6 35B A3B",
    "Qwen",
    262144,
    65536,
    2619,
    15229,
    "rvts",
    "Qwen3.6 35B A3B is a native vision-language MoE model with hybrid attention. Compared to Qwen3.5 35B A3B, Alibaba reports stronger agentic coding, mathematical and code reasoning, and better spatial understanding (including object localization and detection)."
  ],
  [
    "qwen3.6-max-preview",
    "Qwen3.6 Max Preview",
    "Qwen",
    245760,
    65536,
    11349,
    71877,
    "rts",
    "Qwen3.6-Max-Preview is Alibaba's flagship preview model with over 1 trillion parameters. It supports 262K token context, 100+ languages, and excels in agentic coding, multi-file analysis, and long-context tasks"
  ],
  [
    "gemma-4-26b-a4b-it",
    "Gemma 4 26B A4B",
    "Google",
    262144,
    65536,
    1067,
    3492,
    "rvts",
    "Google's Gemma 4 26B A4B instruction-tuned model built for scalable reasoning, coding, long-context, and multimodal workflows."
  ],
  [
    "gemma-4-31b-it",
    "Gemma 4 31B",
    "Google",
    262144,
    65536,
    1067,
    3201,
    "rvts",
    "Google's Gemma 4 31B instruction-tuned model for heavier reasoning, coding, agentic workflows, and long-context multimodal understanding."
  ],
  [
    "kimi-k2.6",
    "Kimi K2.6",
    "Moonshot",
    1000000,
    65536,
    5529,
    27645,
    "rvtsc",
    "Kimi K2.6 Code is currently in preview/testing and is built for long-context coding, tool use, and agent-style workflows."
  ],
  [
    "glm-5.1",
    "GLM 5.1",
    "Zhipu AI",
    202752,
    65536,
    9118,
    29100,
    "rtsc",
    "GLM-5.1 is Zhipu's next-level open source model, ranking #1 in open source and #3 globally across SWE-Bench Pro, Terminal-Bench, and NL2Repo (as of April 2026). Built for long-horizon tasks, it can run autonomously for up to 8 hours."
  ],
  [
    "mercury-2",
    "Mercury 2",
    "Inception",
    128000,
    65536,
    2231,
    6693,
    "rtsc",
    "Mercury 2 â the world's fastest reasoning language model, built to make production AI feel instant."
  ],
  [
    "seedream-v5.0-lite",
    "Seedream 5.0 Lite",
    "ByteDance",
    131072,
    65536,
    3735,
    11205,
    "v",
    "Seedream 5.0 Lite is ByteDance's latest AI image generation model that goes beyond just following your prompt â it actually reasons through what you're trying to create. It's the first image model with built-in real-time web search, so it can pull up-to-d..."
  ],
  [
    "qwen3.5-122b-a10b",
    "Qwen 3.5 122B A10B",
    "Qwen",
    260096,
    65536,
    3589,
    28518,
    "rvts",
    "Qwen 3.5 122B A10B is Alibaba's high-end native vision-language model in the Qwen 3.5 family with strong text and multimodal performance."
  ],
  [
    "qwen3.5-27b",
    "Qwen 3.5 27",
    "Qwen",
    260096,
    65536,
    2716,
    21340,
    "rvts",
    "Qwen 3.5 27B is a native vision-language dense model optimized for fast responses while balancing quality and inference speed."
  ],
  [
    "qwen3.5-35b-a3b",
    "Qwen 3.5 35B A3B",
    "Qwen",
    260096,
    65536,
    1746,
    4462,
    "rvts",
    "Qwen 3.5 35B A3B is a native vision-language MoE model with hybrid attention designed for efficient inference and strong general performance"
  ],
  [
    "qwen3.5-flash",
    "Qwen 3.5 Flash",
    "Qwen",
    991808,
    65536,
    873,
    3589,
    "rvts",
    "Qwen 3.5 Flash is the fastest and cheapest native Qwen 3.5 vision-language model with a 1M-token context window."
  ],
  [
    "deepseek-r1",
    "DeepSeek R1",
    "DeepSeek",
    163840,
    65536,
    3589,
    15132,
    "rts",
    "DeepSeek-R1 is the first-generation reasoning model built atop DeepSeek-V3 (671B total parameters, 37B activated per token). It incorporates large-scale reinforcement learning (RL) to enhance its chain-of-thought and reasoning capabilities, delivering stron..."
  ],
  [
    "phoenix-1.0",
    "Phoenix 1.0",
    "Leonardo",
    131072,
    65536,
    1164,
    3492,
    "v",
    "Leonardo.AI's state-of-the-art model designed for incredible prompt adherence and crystal-clear text rendition, perfect for creating highly specific and coherent visuals."
  ],
  [
    "lucid-origin",
    "Lucid Origin",
    "Leonardo",
    131072,
    65536,
    3201,
    9603,
    "v",
    "Leonardo.AI's most versatile and responsive model, built to handle everything from sharp graphic design and HD renders to complex creative directions. It excels at following detailed prompts, rendering accurate text, and mastering styles ranging from styliz..."
  ],
  [
    "flux-2-dev",
    "FLUX.2 [dev]",
    "Black Forest Labs",
    131072,
    65536,
    2177,
    6531,
    "v",
    "FLUX.2 [dev] is an image model from Black Forest Labs where you can generate highly realistic and detailed images, with multi-reference support."
  ],
  [
    "flux-1-schnell",
    "FLUX.1 [schnell]",
    "Black Forest Labs",
    131072,
    65536,
    900,
    2700,
    "v",
    "A lightning-fast text-to-image model from Black Forest Labs, optimized for rapid generation and scalable creative workflows."
  ],
  [
    "sdxl",
    "SDXL",
    "Stability AI",
    131072,
    65536,
    907,
    2721,
    "v",
    "Stable Diffusion XL (SDXL) is a high-quality AI image generator that creates detailed images from text prompts with improved realism and control."
  ],
  [
    "flux-2-klein-9b",
    "FLUX.2 [klein] 9B",
    "Black Forest Labs",
    131072,
    65536,
    1088,
    3264,
    "v",
    "A highly optimized, distilled version of the FLUX architecture designed for lightning-fast generations without compromising on quality. It specializes in real-time creative workflows, offering an ideal balance of speed and artistic detail for high-performan..."
  ],
  [
    "flux-2-klein-4b",
    "FLUX.2 [klein] 4B",
    "Black Forest Labs",
    131072,
    65536,
    1088,
    3264,
    "v",
    "A highly optimized, distilled version of the FLUX architecture designed for lightning-fast generations without compromising on quality. It specializes in real-time creative workflows, offering an ideal balance of speed and artistic detail for high-performan..."
  ],
  [
    "kimi-k2.5",
    "Kimi K2.5",
    "Moonshot",
    262144,
    65536,
    3298,
    21049,
    "rvtsc",
    "Kimi K2.5 is Moonshot AI's native multimodal model built on Kimi K2 with ~15T mixed visual and text tokens, delivering strong general reasoning, visual coding, and agentic tool-calling."
  ],
  [
    "minimax-m2.5",
    "MiniMax M2.5",
    "MiniMax",
    204800,
    65536,
    3298,
    13289,
    "rts",
    "MiniMax M2.5 is a productivity-focused flagship model that builds on M2.1 with stronger coding and real-world office workflow performance (Word, Excel, PowerPoint), plus better tool-use planning and token efficiency."
  ],
  [
    "glm-5",
    "GLM 5",
    "Zhipu AI",
    200000,
    65536,
    8342,
    24735,
    "rtsc",
    "GLM-5 is Z.aiâs flagship open-source foundation model engineered for complex systems design and long-horizon agent workflows. Built for expert developers, it delivers production-grade performance on large-scale programming tasks, rivaling leading closed-s..."
  ],
  [
    "gemma-3n-e2b-it",
    "Gemma 3n 2B",
    "Google",
    8192,
    8192,
    291,
    194,
    "ts",
    "Gemma 3n E2B IT is a multimodal, instruction-tuned model developed by Google DeepMind, designed to operate efficiently at an effective parameter size of 2B while leveraging a 6B architecture. Based on the MatFormer architecture, it supports nested submodels..."
  ],
  [
    "gemma-3-4b-it",
    "Gemma 3 4B",
    "Google",
    32768,
    32768,
    97,
    291,
    "ts",
    "Gemma 3 introduces multimodality, supporting vision-language input and text outputs. It understands over 140 languages, and offers improved math, reasoning, and chat capabilities, including structured outputs and function calling."
  ],
  [
    "gemma-3-12b-it",
    "Gemma 3 12B",
    "Google",
    32768,
    32768,
    291,
    970,
    "ts",
    "Gemma 3 introduces multimodality, supporting vision-language input and text outputs. It understands over 140 languages, and offers improved math, reasoning, and chat capabilities, including structured outputs and function calling. Gemma 3 12B is the second..."
  ],
  [
    "command-a-03-2025",
    "Command A (03-2025)",
    "Cohere",
    256000,
    65536,
    21340,
    97000,
    "ts",
    "Command A is Cohere's most performant model to date, excelling at tool use, agents, retrieval augmented generation (RAG), and multilingual use cases. Command A has a context length of 256K, only requires two GPUs to run, and has 150% higher throughput compa..."
  ],
  [
    "command-r7b-12-2024",
    "Command R7B (12-2024)",
    "Cohere",
    128000,
    65536,
    364,
    1261,
    "ts",
    "command-r7b-12-2024 is a small, fast update delivered in December 2024. It excels at RAG, tool use, agents, and similar tasks requiring complex reasoning and multiple steps."
  ],
  [
    "command-a-translate-08-2025",
    "Command A Translate",
    "Cohere",
    8000,
    8000,
    21340,
    97000,
    "ts",
    "Command A Translate is Cohere's state of the art machine translation model, excelling at a variety of translation tasks on 23 languages: English, French, Spanish, Italian, German, Portuguese, Japanese, Korean, Chinese, Arabic, Russian, Polish, Turkish, Viet..."
  ],
  [
    "command-a-reasoning-08-2025",
    "Command A Reasoning",
    "Cohere",
    256000,
    65536,
    22310,
    97000,
    "rts",
    "Command A Reasoning is Cohere's first reasoning model, able to 'think' before generating an output in a way that allows it to perform well in certain kinds of nuanced problem-solving and agent-based tasks in 23 languages."
  ],
  [
    "command-r-08-2024",
    "Command R (08-2024)",
    "Cohere",
    128000,
    65536,
    1455,
    5820,
    "ts",
    "command-r-08-2024 is an update of the Command R model, delivered in August 2024."
  ],
  [
    "glm-4.7",
    "GLM 4.7",
    "Zhipu AI",
    202752,
    65536,
    3880,
    16975,
    "rtsc",
    "GLM-4.7 is Z.AIâs latest flagship model, featuring upgrades in two key areas: enhanced programming capabilities and more stable multi-step reasoning/execution. It demonstrates significant improvements in executing complex agent tasks while delivering more..."
  ],
  [
    "nemotron-3-nano-30b-a3b",
    "Nemotron 3 Nano 30B A3B",
    "NVIDIA",
    256000,
    65536,
    970,
    1455,
    "rts",
    "NVIDIA Nemotron 3 Nano 30B A3B is a small language MoE model with highest compute efficiency and accuracy for developers to build specialized agentic AI systems. The model is fully open with open-weights, datasets and recipes so developers can easily custom..."
  ],
  [
    "deepseek-v3.2",
    "DeepSeek V3.2",
    "DeepSeek",
    163840,
    65536,
    2425,
    3783,
    "tsc",
    "DeepSeek-V3.2 is a large language model designed to harmonize high computational efficiency with strong reasoning and agentic tool-use performance. It introduces DeepSeek Sparse Attention (DSA), a fine-grained sparse attention mechanism that reduces trainin..."
  ],
  [
    "devstral-2512",
    "Devstral 2 2512",
    "Mistral",
    262144,
    65536,
    3880,
    13580,
    "tsc",
    "Devstral 2 is a state-of-the-art open-source model by Mistral AI specializing in agentic coding. It is a 123B-parameter dense transformer model supporting a 256K context window. Devstral 2 supports exploring codebases and orchestrating changes across multip..."
  ],
  [
    "glm-4.6",
    "GLM 4.6",
    "Zhipu AI",
    202752,
    65536,
    4171,
    16975,
    "rtsc",
    "Compared with GLM-4.5, this generation brings several key improvements: Longer context window: The context window has been expanded from 128K to 200K tokens, enabling the model to handle more complex agentic tasks. Superior coding performance: The model ach..."
  ],
  [
    "deepseek-v3.2-exp",
    "DeepSeek V3.2 Exp",
    "DeepSeek",
    163840,
    65536,
    2425,
    3880,
    "ts",
    "DeepSeek-V3.2-Exp is an experimental large language model released by DeepSeek as an intermediate step between V3.1 and future architectures. It introduces DeepSeek Sparse Attention (DSA), a fine-grained sparse attention mechanism designed to improve traini..."
  ],
  [
    "qwen3-235b-a22b-2507",
    "Qwen3 235B A22B Instruct 2507",
    "Zhipu AI",
    262000,
    65536,
    1707,
    6829,
    "ts",
    "A multilingual, instruction-tuned mixture-of-experts language model based on the Qwen3-235B architecture, with 22B active parameters per forward pass. It is optimized for general-purpose text generation, including instruction following, logical reasoning, m..."
  ],
  [
    "qwen3-235b-a22b-thinking-2507",
    "Qwen3 235B A22B Thinking 2507",
    "Zhipu AI",
    262000,
    65536,
    1707,
    6829,
    "rts",
    "A high-performance, open-weight Mixture-of-Experts (MoE) language model optimized for complex reasoning tasks. It activates 22B of its 235B parameters per forward pass and natively supports up to 262,144 tokens of context."
  ],
  [
    "aion-rp-llama-3.1-8b",
    "Aion-RP 1.0 8B",
    "Aion Labs",
    32768,
    32768,
    1940,
    2716,
    "ts",
    "Aion-RP-Llama-3.1-8B is a fine-tuned base model available through the Routeway API for general-purpose text generation and multi-turn conversational tasks. It is not instruction-tuned. Use of this model remains subject to Routeway's Acceptable Use Policy an..."
  ],
  [
    "deepseek-v3.1",
    "DeepSeek V3.1",
    "DeepSeek",
    163840,
    65536,
    1746,
    6208,
    "ts",
    "DeepSeek-V3.1 is a large hybrid reasoning model (671B parameters, 37B active) that supports both thinking and non-thinking modes via prompt templates. It extends the DeepSeek-V3 base with a two-phase long-context training process, reaching up to 128K tokens..."
  ],
  [
    "glm-4.5-air",
    "GLM 4.5 Air",
    "Zhipu AI",
    131072,
    65536,
    970,
    970,
    "rtsc",
    "The GLM-4.5 series models are foundation models designed for intelligent agents. GLM-4.5 has 355 billion total parameters with 32 billion active parameters, while GLM-4.5-Air adopts a more compact design with 106 billion total parameters and 12 billion acti..."
  ],
  [
    "llama-4-maverick",
    "Llama 4 Maverick",
    "Meta",
    1048576,
    65536,
    1067,
    4268,
    "vts",
    "Llama 4 Maverick 17B Instruct (128E) is a high-capacity multimodal language model from Meta, built on a mixture-of-experts (MoE) architecture with 128 experts and 17 billion active parameters per forward pass (400B total). It supports multilingual text and..."
  ],
  [
    "llama-4-scout",
    "Llama 4 Scout",
    "Meta",
    1048576,
    65536,
    970,
    2183,
    "vts",
    "Llama 4 Scout 17B Instruct (16E) is a mixture-of-experts (MoE) language model developed by Meta, activating 17 billion parameters out of a total of 109B. It supports native multimodal input (text and image) and multilingual output (text and code) across 12..."
  ],
  [
    "deepseek-r1-0528",
    "DeepSeek R1 0528",
    "DeepSeek",
    163840,
    65536,
    3589,
    15132,
    "rts",
    "DeepSeek-R1 is the first-generation reasoning model built atop DeepSeek-V3 (671B total parameters, 37B activated per token). It incorporates large-scale reinforcement learning (RL) to enhance its chain-of-thought and reasoning capabilities, delivering stron..."
  ],
  [
    "deepseek-v3-0324",
    "DeepSeek V3 0324",
    "DeepSeek",
    163840,
    65536,
    2231,
    6208,
    "ts",
    "A powerful Mixture-of-Experts (MoE) language model with 671B total parameters (37B activated per token). Features Multi-head Latent Attention (MLA), auxiliary-loss-free load balancing, and multi-token prediction training. Pre-trained on 14.8T tokens with st..."
  ],
  [
    "llama-3.2-3b-instruct",
    "Llama 3.2 3B Instruct",
    "Meta",
    16384,
    16384,
    194,
    485,
    "ts",
    "Llama 3.2 3B is a 3-billion-parameter multilingual large language model, optimized for advanced natural language processing tasks like dialogue generation, reasoning, and summarization. Designed with the latest transformer architecture, it supports eight la..."
  ],
  [
    "llama-3.1-405b-instruct",
    "Llama 3.1 405B",
    "Meta",
    65536,
    65536,
    14550,
    14550,
    "ts",
    "Meta's latest class of model (Llama 3.1) launched with a variety of sizes & flavors. This is the base 405B pre-trained version. It has demonstrated strong performance compared to leading closed-source models in human evaluations."
  ],
  [
    "llama-3.3-70b-instruct",
    "Llama 3.3 70B Instruct",
    "Meta",
    131072,
    65536,
    970,
    3104,
    "ts",
    "The Meta Llama 3.3 is a 70B-parameter multilingual LLM, pretrained and instruction-tuned for text-only input and output. Optimized for multilingual dialogue, it outperforms many open and closed models on key benchmarks."
  ],
  [
    "nano-banana-2",
    "Nano Banana 2",
    "Google",
    131072,
    65536,
    7760,
    23280,
    "v",
    "Google Nano Banana 2 (Gemini 3.1 Flash Image) for fast text-to-image"
  ],
  [
    "nano-banana-2-fast",
    "Nano Banana 2 Fast",
    "Google",
    131072,
    65536,
    4365,
    13095,
    "v",
    "Google Nano Banana 2 Fast (Gemini 3.1 Flash Image) is the cheaper Nano Banana 2 variant for unified text-to-image"
  ],
  [
    "nano-banana-pro",
    "Nano Banana Pro",
    "Google",
    131072,
    65536,
    13580,
    40740,
    "v",
    "Nano Banana 2 is Google's latest AI image generation model from DeepMind. It combines the advanced capabilities of Nano Banana Pro â including high-quality outputs, strong subject consistency, precise prompt following, and rich world knowledge â with th..."
  ],
  [
    "nano-banana-pro-ultra",
    "Nano Banana Pro Ultra",
    "Google",
    131072,
    65536,
    14550,
    43650,
    "v",
    "Google's Nano Banana Pro Ultra (Gemini 3.0 Pro Image) pushes our phone-optimized pipeline to 4K and 8K detail. It's tuned for instant, high-clarity compositions, balanced lighting, and accurate scene understanding straight from natural language prompts."
  ],
  [
    "seedream-v4",
    "Seedream 4.0",
    "ByteDance",
    131072,
    65536,
    3201,
    9603,
    "v",
    "Seedream 4.0 is a state-of-art image model."
  ],
  [
    "seedream-v4.5",
    "Seedream 4.5",
    "ByteDance",
    131072,
    65536,
    4268,
    12804,
    "v",
    "Seedream 4.5 is the latest image model with improved quality."
  ],
  [
    "seedream-v4.5-sequential",
    "Seedream 4.5 Sequential",
    "ByteDance",
    131072,
    65536,
    4268,
    12804,
    "v",
    "Seedream 4.5 Sequential generates multiple consistent images with character and object consistency. Maintains unified palette, lighting, and style across outputs."
  ],
  [
    "seedream-v5.0-lite-sequential",
    "Seedream 5.0 Lite Sequential",
    "ByteDance",
    131072,
    65536,
    3735,
    11205,
    "v",
    "Seedream 5.0 Lite Sequential generates consistent multi-image sets in one run, with unified style, palette, and character continuity."
  ],
  [
    "hunyuan-image-3",
    "Hunyuan Image 3",
    "Tencent",
    131072,
    65536,
    5335,
    16005,
    "v",
    "State-of-the-art text-to-image model producing high-quality, emotionally resonant visuals with strong prompt adherence."
  ],
  [
    "hunyuan-image-3-instruct",
    "Hunyuan Image 3 Instruct",
    "Tencent",
    131072,
    65536,
    12804,
    38412,
    "v",
    "Tencent's Hunyuan Image 3 Instruct model for text-to-image generation."
  ],
  [
    "cogview-4",
    "CogView-4",
    "Zhipu AI",
    131072,
    65536,
    1067,
    3201,
    "v",
    "CogView-4 turns detailed prompts into precise, high-quality images with strong composition and quick iteration. Supports standard (fast) and HD (richer detail) quality modes plus multiple aspect ratios."
  ],
  [
    "glm-image",
    "GLM Image",
    "Zhipu AI",
    131072,
    65536,
    2721,
    8163,
    "v",
    "GLM Image is a text-to-image model with flexible sizing, prompt expansion, and JPEG/PNG/WebP output formats."
  ],
  [
    "nano-banana",
    "Nano Banana",
    "Google",
    131072,
    65536,
    7760,
    23280,
    "v",
    "Google's lightweight text-to-image model. Fast, high-quality visuals with versatile style support."
  ],
  [
    "riverflow-2-fast",
    "Riverflow 2 Fast",
    "Sourceful",
    131072,
    65536,
    3201,
    9603,
    "v",
    "Lightweight Riverflow 2 variant tuned for quick generations, ideal for fast iterations on packaging and layouts."
  ],
  [
    "riverflow-2-standard",
    "Riverflow 2 Standard",
    "Sourceful",
    131072,
    65536,
    3735,
    11205,
    "v",
    "Balanced Riverflow 2 variant combining realistic output, strong prompt adherence, and robust editing performance."
  ],
  [
    "riverflow-2-max",
    "Riverflow 2 Max",
    "Sourceful",
    131072,
    65536,
    8003,
    24009,
    "v",
    "Highest-fidelity Riverflow 2 variant for production-ready creative with the strongest detail and editing quality."
  ],
  [
    "riverflow-2.0-pro",
    "Riverflow 2.0 Pro",
    "Sourceful",
    131072,
    65536,
    14405,
    43215,
    "v",
    "Agentic image model optimized for robust, high-precision text-to-image generation."
  ],
  [
    "minimax-image-01",
    "MiniMax Image-01",
    "MiniMax",
    131072,
    65536,
    900,
    2700,
    "v",
    "MiniMax Image-01 generates high-quality images from text."
  ],
  [
    "flux-2-turbo",
    "FLUX.2 [turbo]",
    "Black Forest Labs",
    131072,
    65536,
    1814,
    5442,
    "v",
    "FLUX.2 [turbo] is a speed-optimized image model for real-time workflows with strong prompt adherence and clean typography."
  ],
  [
    "flux-2-flash",
    "FLUX.2 [flash]",
    "Black Forest Labs",
    131072,
    65536,
    1451,
    4353,
    "v",
    "FLUX.2 [flash] is a fast text-to-image model built for low-latency, high-volume generation with realistic renders and crisp on-image text. A strong default for rapid iteration, batch pipelines, and production creatives."
  ],
  [
    "flux-2-dev-lora",
    "FLUX.2 [dev] LoRA",
    "Black Forest Labs",
    131072,
    65536,
    3265,
    9795,
    "v",
    "FLUX.2 [dev] with LoRA support delivers fast, studio-quality text-to-image generation with enhanced realism, crisper text rendering, and personalized styles via custom LoRA adapters. Supports up to 4 LoRAs for brand-specific outputs."
  ],
  [
    "flux-2-flex",
    "FLUX.2 [flex]",
    "Black Forest Labs",
    131072,
    65536,
    4353,
    13059,
    "v",
    "FLUX.2 [flex] from Black Forest Labs. Lightweight open-source generation that maintains professional quality at high speed, delivering efficiency without compromising output fidelity. Enhanced realism, crisper text generation, and native editing capabilities."
  ],
  [
    "flux-2-pro",
    "FLUX.2 [pro]",
    "Black Forest Labs",
    131072,
    65536,
    5442,
    16326,
    "v",
    "FLUX.2 [pro] from Black Forest Labs delivers enhanced realism, crisper text generation, and native editing capabilities. A lightweight open-source model optimized for rapid prototyping, high-volume generation, and custom LoRA fine-tuning workflows."
  ],
  [
    "flux-2-max",
    "FLUX.2 [max]",
    "Black Forest Labs",
    131072,
    65536,
    5442,
    16326,
    "v",
    "FLUX.2 [max] from Black Forest Labs delivers production-grade text-to-image generation with enhanced realism, sharper text rendering, and native editing for reliable, repeatable results. A flagship model tuned for professional-quality images without paramet..."
  ],
  [
    "z-image-base",
    "Z Image Base",
    "Zhipu AI",
    131072,
    65536,
    1814,
    5442,
    "v",
    "Z Image Base is a 6B-parameter model that supports text-to-image."
  ],
  [
    "z-image-turbo",
    "Z Image Turbo",
    "Zhipu AI",
    131072,
    65536,
    1270,
    3810,
    "v",
    "Z Image Turbo is a fast, high-quality image generation model optimized for speed. Generate detailed images with cinematic quality, film grain effects, and artistic styles."
  ],
  [
    "z-image-turbo-lora",
    "Z Image Turbo LoRA",
    "Zhipu AI",
    131072,
    65536,
    1814,
    5442,
    "v",
    "Z Image Turbo LoRA supports up to 3 LoRAs for custom styles, characters, or brand identity."
  ],
  [
    "vidu-q2",
    "Vidu Q2",
    "Vidu",
    131072,
    65536,
    3201,
    9603,
    "v",
    "Vidu Q2 is a high-end text-to-image model with cinematic lighting and clean composition. Supports up to 4K resolution and flexible aspect ratios."
  ],
  [
    "seedream-v3",
    "SeeDream 3.0",
    "ByteDance",
    131072,
    65536,
    4268,
    12804,
    "v",
    "Generate images using Bytedance's SeedDream 3.0 model. Native 2K high resolution output with exceptional text layout, accurate text generation, photorealistic portraits, and fast generation."
  ],
  [
    "imagen-4",
    "Imagen 4",
    "Google",
    131072,
    65536,
    3880,
    11640,
    "v",
    "Google's Imagen 4 model. Generates high-quality images with excellent detail and composition. Supports diverse art styles from photorealism to animation."
  ],
  [
    "hidream",
    "Hidream",
    "HiDream",
    131072,
    65536,
    1633,
    4899,
    "v",
    "Hidream I1 Full, the latest and greatest image generation model from Hidream."
  ],
  [
    "flux-1-crea-dev",
    "Flux 1 Krea Dev",
    "Black Forest Labs",
    131072,
    65536,
    1270,
    3810,
    "v",
    "Same as Flux Dev in every way except it's Flux Krea. High-quality image generation with excellent prompt adherence."
  ],
  [
    "ideogram-v3-quality",
    "Ideogram V3 Quality",
    "Ideogram",
    131072,
    65536,
    9603,
    28809,
    "v",
    "Ideogram V3 (Quality) offers the highest fidelity images of the Ideogram series and poster-grade text rendering capabilities."
  ],
  [
    "recraft-v3",
    "Recraft V3",
    "Recraft",
    131072,
    65536,
    4268,
    12804,
    "v",
    "Recraft V3 is a state-of-the-art image generation model that is known for its high quality and prompt adherence."
  ],
  [
    "recraft-v4",
    "Recraft V4",
    "Recraft",
    131072,
    65536,
    4268,
    12804,
    "v",
    "Recraft V4 is a text-to-image model designed for professional design and marketing use cases."
  ],
  [
    "recraft-v4-pro",
    "Recraft V4 Pro",
    "Recraft",
    131072,
    65536,
    26675,
    80025,
    "v",
    "Recraft V4 Pro is a professional text-to-image model for premium design and marketing output."
  ],
  [
    "sdxl-arlimix-v1",
    "SDXL ArliMix V1",
    "Stability AI",
    131072,
    65536,
    907,
    2721,
    "v",
    "Image generation using SDXL ArliMix V1 via Arli AI. Cartoon-like generation."
  ],
  [
    "flux-1.1-pro",
    "Flux Pro V1.1 Ultra",
    "Black Forest Labs",
    131072,
    65536,
    6402,
    19206,
    "v",
    "Excellent image quality, prompt adherence, and output diversity."
  ],
  [
    "chroma",
    "Chroma",
    "WaveSpeed",
    131072,
    65536,
    2721,
    8163,
    "v",
    "Text-to-image model available through the Routeway API, provided by WaveSpeed. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "ideogram-v2",
    "Ideogram V2",
    "Ideogram",
    131072,
    65536,
    14511,
    43533,
    "v",
    "An excellent image model with state of the art inpainting, prompt comprehension and especially text rendering."
  ],
  [
    "flux-lightning",
    "Flux Lightning",
    "Black Forest Labs",
    131072,
    65536,
    1088,
    3264,
    "v",
    "Juggernaut Lightning by FAL, for the fastest text-to-image generation with high-quality results."
  ],
  [
    "stable-diffusion-v3.5-large",
    "Stable Diffusion 3.5 Large",
    "Stability AI",
    131072,
    65536,
    12329,
    36987,
    "v",
    "Stable Diffusion's newest model. Generates a wide variety of images reflecting different styles without complex prompting."
  ],
  [
    "ideogram-v2-turbo",
    "Ideogram V2 Turbo",
    "Ideogram",
    131072,
    65536,
    9070,
    27210,
    "v",
    "A fast image model with state of the art inpainting, prompt comprehension and especially text rendering."
  ],
  [
    "playground-v2.5",
    "Playground V2.5",
    "Playground",
    131072,
    65536,
    907,
    2721,
    "v",
    "Playground V2.5 outperforms SDXL in many user tests. Suitable for a broad range of images."
  ],
  [
    "ideogram-v3-turbo",
    "Ideogram V3 Turbo",
    "Ideogram",
    131072,
    65536,
    5442,
    16326,
    "v",
    "Ideogram V3 (Turbo) generates images with lightning-fast speed and high text rendering accuracy."
  ],
  [
    "ideogram-v3-default",
    "Ideogram V3",
    "Ideogram",
    131072,
    65536,
    9603,
    28809,
    "v",
    "Ideogram V3 (Default) provides a good balance between speed and quality for text-to-image generation."
  ],
  [
    "hidream-i1-fast",
    "HiDream-I1 Fast",
    "HiDream",
    131072,
    65536,
    900,
    2700,
    "v",
    "Fast image generation model. Optimized for speed while maintaining good quality."
  ],
  [
    "juggernaut-pro-flux",
    "Juggernaut Pro Flux",
    "Black Forest Labs",
    131072,
    65536,
    1814,
    5442,
    "v",
    "Premium quality image generation with Juggernaut Pro Flux. Delivers exceptional detail and artistic quality."
  ],
  [
    "juggernaut-lightning-flux",
    "Juggernaut Lightning Flux",
    "Black Forest Labs",
    131072,
    65536,
    907,
    2721,
    "v",
    "Ultra-fast image generation with Juggernaut Lightning Flux. Optimized for speed while maintaining good quality."
  ],
  [
    "proteus",
    "Proteus",
    "Proteus",
    131072,
    65536,
    900,
    2700,
    "v",
    "Proteus model - high-quality image generation with excellent detail and artistic capabilities."
  ],
  [
    "gemma-4-31b-it-gembrain-heretic",
    "Gemma 4 31b It Gembrain Heretic",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvts",
    "Gemma 4 31b It Gembrain Heretic is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-meromero",
    "Gemma 4 26b A4b It Meromero",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Meromero is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-meromero:free",
    "Gemma 4 26B MeroMero (Free)",
    "Google",
    62000,
    62000,
    0,
    0,
    "rvts",
    "Gemma 4 26B A4B IT MeroMero is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-musica",
    "Gemma 4 26b A4b It Musica",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Musica is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-shadowsiren",
    "Gemma 4 26b A4b It Shadowsiren",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Shadowsiren is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-chimerax",
    "Gemma 4 26b A4b It Chimerax",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Chimerax is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-luminous",
    "Gemma 4 26b A4b It Luminous",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Luminous is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-darksoul",
    "Gemma 4 26b A4b It Darksoul",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Darksoul is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-moonlight",
    "Gemma 4 26b A4b It Moonlight",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Moonlight is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-opusdistill",
    "Gemma 4 26b A4b It Opusdistill",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Opusdistill is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "qwen3.8-27b-fable",
    "Qwen3.8 27b Fable",
    "Google",
    131072,
    65536,
    970,
    4268,
    "rvts",
    "Qwen3.8 27b Fable is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-it-gemsicle",
    "Gemma 4 31b It Gemsicle",
    "Google",
    131072,
    65536,
    970,
    4268,
    "rvts",
    "Gemma 4 31b It Gemsicle is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "deepseek-v4.1-flash-1017",
    "DeepSeek V4.1 Flash 1017",
    "DeepSeek",
    1048576,
    65536,
    1940,
    6305,
    "rvtsc",
    "DeepSeek V4.1 Flash 1017 is an efficiency-optimized Mixture-of-Experts model from DeepSeek with a 1M-token context window, built for fast inference, reasoning, coding, and agent workflows."
  ],
  [
    "muse-spark-open",
    "Muse Spark Open",
    "Meta",
    1048576,
    65536,
    12125,
    41225,
    "rvts",
    "Muse Spark Open is a reasoning model from Meta with a 1M-token context window, designed for complex agentic tasks."
  ]
] as const;

export function toRoutewaySlug(upstreamId: string): string {
  return upstreamId
    .trim()
    .toLowerCase()
    .replace(/:free$/i, "-free")
    .replace(/[^a-z0-9._-]+/g, "-");
}

export function buildRoutewayDatabaseSpecs(existingSlugs: ReadonlySet<string>) {
  const seen = new Set<string>(Array.from(existingSlugs).map((s) => s.toLowerCase()));
  const specs: Array<{
    slug: string;
    canonicalId: string;
    name: string;
    description: string;
    isFree: boolean;
    contextWindow: number;
    maxOutputTokens: number;
    input: number;
    output: number;
    toolCalls: boolean;
    reasoning: boolean;
    vision: boolean;
    structured: boolean;
    rank: number;
    popularity: number;
    links: Array<{ provider: string; providerModelId: string; priority: number }>;
  }> = [];

  ROUTEWAY_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc], idx) => {
    const rawLower = upstreamId.toLowerCase();
    const rwSlug = toRoutewaySlug(upstreamId);
    if (seen.has(rawLower) || seen.has(rwSlug)) return;
    seen.add(rawLower);
    seen.add(rwSlug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    specs.push({
      slug: rwSlug,
      canonicalId: upstreamId,
      name: displayName,
      description: desc || `${displayName} by ${family} via ProRouter unified API.`,
      isFree: false,
      contextWindow: ctx,
      maxOutputTokens: maxOut,
      input: inPaise,
      output: outPaise,
      toolCalls: hasT,
      reasoning: hasR,
      vision: hasV,
      structured: hasS || hasT,
      rank: 1100 + idx,
      popularity: Math.max(350, 2100 - idx * 8),
      links: [
        { provider: "routeway", providerModelId: upstreamId, priority: 23 },
        { provider: "grexlabs", providerModelId: resolveGrexlabsPrimaryModel(rwSlug), priority: 26 },
      ],
    });
  });

  return specs;
}
