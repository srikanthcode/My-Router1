import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Interactive AI Playground — Test Frontier AI Models in Real-Time",
  description:
    "Test and chat with Moonshot Kimi K2.7 Code, DeepSeek V4.1 Flash, Claude Sonnet, Alibaba Qwen 3.8, and OpenAI models live. Real-time token streaming, zero latency, and parameter inspection.",
  path: "/chat",
  keywords: [
    "AI playground",
    "test AI models",
    "Kimi K2.7 Code playground",
    "DeepSeek V4.1 Flash playground",
    "Claude Sonnet test",
    "free AI chat",
    "streaming LLM inference",
    "ProRouter playground",
  ],
  openGraphTitle: "Interactive AI Playground — Test Frontier AI Models in Real-Time | ProRouter",
});

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
