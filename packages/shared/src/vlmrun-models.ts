import { resolveGrexlabsPrimaryModel } from "./grexlabs-fallback.js";

export const VLMRUN_DEFAULT_BASE_URL = "https://gateway.vlm.run/v1/openai";

export type VlmRunRawTuple = readonly [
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

export const VLMRUN_RAW_MODELS: readonly VlmRunRawTuple[] = [
  [
    "google/gemini-3.5-flash-lite",
    "Gemini 3.5 Flash Lite",
    "Google",
    1048576,
    262144,
    2910,
    24250,
    "vts",
    "Fastest and cheapest Gemini tier. Multimodal chat; emits no reasoning tokens."
  ],
  [
    "google/gemini-3.7-flash",
    "Gemini 3.7 Flash",
    "Google",
    1048576,
    262144,
    7275,
    36375,
    "rvts",
    "Newest Gemini Flash tier with extended reasoning. Multimodal chat + native video."
  ],
  [
    "google/gemini-3.8-flash",
    "Gemini 3.8 Flash",
    "Google",
    1048576,
    262144,
    7275,
    36375,
    "rvts",
    "Newest Gemini Flash tier. Multimodal chat with reasoning, native video and whole-PDF reads."
  ],
  [
    "google/gemini-4-argon",
    "Gemini 4 Argon",
    "Google",
    1048576,
    262144,
    19400,
    97000,
    "rvts",
    "Google's flagship reasoning model for coding, math, science and multi-step agents. Multimodal chat."
  ],
  [
    "google/gemini-4-carbon",
    "Gemini 4 Carbon",
    "Google",
    1048576,
    262144,
    19400,
    97000,
    "rvts",
    "Google's frontier reasoning model for coding, cybersecurity and long-horizon agents. Multimodal chat."
  ],
  [
    "google/gemini-robotics-er-2-preview",
    "Gemini Robotics-ER 2 (preview)",
    "Google",
    131072,
    32768,
    9700,
    48500,
    "rvts",
    "Embodied-reasoning VLM for robotics. Text, multi-image, and native video."
  ],
  [
    "moonshotai/kimi-k3",
    "Kimi K3",
    "Moonshot",
    262144,
    65536,
    29100,
    145500,
    "rvts",
    "Moonshot Kimi K3. Text, multi-image, and native video."
  ],
  [
    "minimax/minimax-m3",
    "MiniMax M3",
    "MiniMax",
    1048576,
    262144,
    2910,
    11640,
    "rvts",
    "MiniMax M3. Text, multi-image, and native video. Reasoning model."
  ],
  [
    "meta/muse-glimmer-30b",
    "Muse Glimmer 30B",
    "Meta",
    131072,
    32768,
    3395,
    14550,
    "rvts",
    "Meta Muse Glimmer 30B. Text, multi-image, and native video."
  ],
  [
    "meta/muse-spark-1.2",
    "Muse Spark 1.2",
    "Meta",
    1048576,
    262144,
    12125,
    41225,
    "rvts",
    "Meta Muse Spark 1.2. Text, multi-image, and native video. Reasoning model."
  ],
  [
    "google/diffusiongemma-26b-a4b-it",
    "DiffusionGemma 26B-A4B",
    "Google",
    81920,
    20480,
    3395,
    14550,
    "rvt",
    "Block-diffusion Gemma 4 26B-A4B: chat over text and up to 8 images, and System One typed decisions on POST /typesafe/v1/systemone."
  ],
  [
    "rednote-hilab/dots.mocr",
    "dots.mocr",
    "RedNote",
    24576,
    16384,
    1940,
    3880,
    "vs",
    "Multilingual document layout parsing and markdown OCR."
  ],
  [
    "google/embeddinggemma-2",
    "EmbeddingGemma 2",
    "Google",
    8192,
    2048,
    175,
    175,
    "vs",
    "Multimodal embedding model: text, image and video in one 768-dimensional space, truncatable to 512, 256 or 128."
  ],
  [
    "microsoft/florence-2-base-ft",
    "Florence-2 Base FT",
    "Microsoft",
    131072,
    32768,
    900,
    2700,
    "vs",
    "Vision foundation model for captioning, OCR, detection, and region tasks."
  ],
  [
    "google/gemma4-26b-a4b-it",
    "Gemma 4 26B-A4B Instruct",
    "Google",
    81920,
    20480,
    970,
    2910,
    "vts",
    "Google Gemma 4 26B MoE (4B active), instruction-tuned. Text, up to 64 images, or one video per request."
  ],
  [
    "google/gemma4-e2b-it",
    "Gemma 4 E2B Instruct",
    "Google",
    131072,
    32768,
    900,
    2700,
    "vs",
    "Google Gemma 4 E2B for live video and audio; a reply to your prompt for each frame read, and a transcript of the audio as it is spoken (Nemotron streaming ASR). Also served as vlm-run/live-preview."
  ],
  [
    "ibm-granite/granite-docling-v2-2b",
    "Granite Docling V2 2B",
    "IBM",
    32768,
    16384,
    970,
    1940,
    "vs",
    "IBM Granite Docling V2 (2B): page to Markdown with HTML tables; `parse` for each element's box, type and text, `layout` for boxes and types only; `ocr`, `table` or `formula` for just that content."
  ],
  [
    "ibm-granite/granite-docling-v2-500m",
    "Granite Docling V2 500M",
    "IBM",
    32768,
    16384,
    970,
    1940,
    "vs",
    "IBM Granite Docling V2 (500M): page to Markdown with HTML tables; `parse` for each element's box, type and text, `layout` for boxes and types only; `ocr`, `table` or `formula` for just that content."
  ],
  [
    "geopavlakos/hamer",
    "HaMeR",
    "Academic",
    131072,
    32768,
    900,
    2700,
    "vs",
    "3D hand mesh recovery (ViT-H, MANO) on an image, tracked across a video, or on live video; RF-DETR and ViTPose+ find the hands."
  ],
  [
    "thinkingmachines/inkling-2-mini",
    "Inkling 2 Mini",
    "Thinking Machines",
    262144,
    16384,
    728,
    2910,
    "rvts",
    "Thinking Machines Inkling 2 Mini, a 26B looped MoE reasoning model. Text and up to 64 images per request."
  ],
  [
    "lightonai/lightonocr-3-4b",
    "LightOnOCR 3 4B",
    "LightOn AI",
    16384,
    4096,
    1940,
    4850,
    "vs",
    "LightOnOCR-3-4B: page to Markdown, or `grounding` for every block with its label and box, charts as HTML tables and images described."
  ],
  [
    "nvidia/nemotron-3.5-parse",
    "Nemotron 3.5 Parse",
    "NVIDIA",
    16384,
    8744,
    970,
    1940,
    "vs",
    "Nemotron 3.5 Parse (0.6B): page to Markdown with HTML tables, `layout` for every block's class and box, or `parse` for both with each block's text."
  ],
  [
    "paddlepaddle/paddleocr-vl-1.8",
    "PaddleOCR-VL 1.8",
    "PaddlePaddle",
    16384,
    4096,
    1455,
    3395,
    "vs",
    "PaddleOCR-VL-1.8 for OCR, tables, formulas, and charts."
  ],
  [
    "nvidia/parakeet-tdt-0.6b-v3",
    "Parakeet TDT 0.6B v3",
    "NVIDIA",
    131072,
    32768,
    161699,
    161699,
    "vs",
    "NeMo Parakeet speech-to-text transcription."
  ],
  [
    "paddleocr/pp-ocrv6",
    "PP-OCRv6",
    "PaddleOCR",
    131072,
    32768,
    194,
    3880,
    "vs",
    "PaddleOCR PP-OCRv6 medium text detection and recognition, GPU end to end; scene OCR JSONL on image chat; text returns plain text; document_url fan-out via text; a video_url reads every sampled frame (ocr, detect)."
  ],
  [
    "qwen/qwen3-vl-embedding-2b",
    "Qwen3-VL Embedding 2B",
    "Qwen",
    8192,
    4096,
    194,
    194,
    "vs",
    "Multimodal embedding model for text, image, and video inputs."
  ],
  [
    "qwen/qwen3.5-0.8b",
    "Qwen3.5 0.8B",
    "Qwen",
    81920,
    4096,
    776,
    1455,
    "vs",
    "Multimodal chat model with up to 64 images or one video per request."
  ],
  [
    "qwen/qwen3.8-27b",
    "Qwen3.8 27B",
    "Qwen",
    262144,
    32000,
    3395,
    24735,
    "rvts",
    "Reasoning-capable multimodal chat model with a 256k on-cluster context window and up to 64 images or one video per request."
  ],
  [
    "qwen/qwen4-35b-a3b",
    "Qwen4 35B A3B",
    "Qwen",
    262144,
    32000,
    1455,
    10670,
    "rvts",
    "Reasoning-capable multimodal MoE chat model (3B active) with a 262k context window, up to 64 images, or one native video per request."
  ],
  [
    "roboflow/rfdetr-large",
    "RF-DETR Large",
    "Roboflow",
    131072,
    32768,
    900,
    2700,
    "vs",
    "RF-DETR Large COCO object detection on images, live video, or tracked across a video; boxes, labels and scores per frame."
  ],
  [
    "roboflow/rfdetr-seg-large",
    "RF-DETR Seg Large",
    "Roboflow",
    131072,
    32768,
    900,
    2700,
    "vs",
    "RF-DETR Seg Large COCO instance segmentation on images, live video, or tracked across a video; instances and a label map per frame."
  ],
  [
    "facebook/sam3.1",
    "SAM 3.1",
    "Meta",
    131072,
    32768,
    900,
    2700,
    "vs",
    "SAM 3.1: instance masks from text, exemplar boxes or clicks on an image or a live video stream; Object Multiplex video tracking."
  ],
  [
    "usyd-community/vitpose-plus-large",
    "ViTPose Plus Large",
    "USyd Community",
    131072,
    32768,
    900,
    2700,
    "vs",
    "2D human pose estimation (ViT-L, 434M); RF-DETR person boxes, COCO 17 keypoints per person, on an image or tracked across a video."
  ],
  [
    "vlm-run/ocr:auto",
    "OCR Auto",
    "VLM Run",
    131072,
    32768,
    900,
    2700,
    "vs",
    "Routes each method to its best OCR engine: ocr and redact to PP-OCRv6, markdown to a fast CPU parser (Nemotron Parse on error), layout to Nemotron Parse (dots.mocr on error)."
  ]
] as const;

export function toVlmRunSlug(upstreamId: string): string {
  const base = upstreamId.includes("/") ? upstreamId.split("/").slice(1).join("-") : upstreamId;
  return base.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}

export function buildVlmRunDatabaseSpecs(existingSlugs: ReadonlySet<string>) {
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

  VLMRUN_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc], idx) => {
    const slug = toVlmRunSlug(upstreamId);
    if (seen.has(slug)) return;
    seen.add(slug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    specs.push({
      slug,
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
      rank: 960 + idx,
      popularity: Math.max(400, 1900 - idx * 12),
      links: [
        { provider: "vlmrun", providerModelId: upstreamId, priority: 21 },
        { provider: "grexlabs", providerModelId: resolveGrexlabsPrimaryModel(slug), priority: 26 },
      ],
    });
  });

  return specs;
}
