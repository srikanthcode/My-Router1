import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Interactive AI Playground — Test AI Models Live",
  description:
    "Test and compare DeepSeek V4.1 Flash 1214 (1M context), DeepSeek V4.1 Flash, Qwen3.8 27B, and GPT-OSS models in real time with streaming responses.",
  path: "/chat",
  keywords: [
    "AI playground",
    "test AI models",
    "DeepSeek V4.1 Flash playground",
    "DeepSeek V4.1 Flash 1214 test",
    "Qwen3.8 27B playground",
    "free AI chat",
    "streaming LLM inference",
    "ProRouter playground",
  ],
  openGraphTitle: "Interactive AI Playground — Test AI Models Live | ProRouter",
});

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
