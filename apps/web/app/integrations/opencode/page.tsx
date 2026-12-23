import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { CopyButton } from "@/components/ui";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Use ProRouter with OpenCode, Cline & Claude Code",
  description:
    "Configure OpenCode, Cline, Kilo Code, Cursor, Claude Code, and Aider to use ProRouter's OpenAI and Anthropic compatible endpoints with one API key.",
  path: "/integrations/opencode",
  keywords: [
    "OpenCode ProRouter",
    "Cline ProRouter setup",
    "Claude Code custom base URL",
    "Kilo Code AI gateway",
  ],
});

const OPENCODE_CONFIG = `{
  "$schema": "https://opencode.ai/config.json",
  "provider": {
    "prorouter": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "ProRouter",
      "options": {
        "baseURL": "https://www.prorouter.in/v1",
        "apiKey": "{env:PROROUTER_API_KEY}"
      },
      "models": {
        "deepseek-v4.1-flash": { "name": "DeepSeek V4.1 Flash" },
        "qwen3.8-27b": { "name": "Qwen3.8-27B" }
      }
    }
  }
}`;

const CLAUDE_CODE_ENV = `export ANTHROPIC_BASE_URL="https://www.prorouter.in"
export ANTHROPIC_API_KEY="$PROROUTER_API_KEY"
claude --model deepseek-v4.1-flash`;

export default function IntegrationsOpenCodePage() {
  return (
    <PublicShell>
      <PageHeader
        eyebrow="Integrations"
        title="Coding Agents & CLI Setup"
        subtitle="Connect OpenCode, Cline, Kilo Code, Claude Code, Cursor, or Aider to ProRouter using standard OpenAI or Anthropic environment settings."
        actions={
          <Link
            href="/dashboard/keys"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-ink hover:bg-accent2 transition-colors"
          >
            <span>Create API Key</span>
            <ArrowRight className="size-3.5" />
          </Link>
        }
      />

      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
        <div className="rounded-xl border border-line bg-panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-line bg-panel2 px-5 py-3">
            <div>
              <h2 className="text-sm font-semibold text-fg">OpenCode (`opencode.json`)</h2>
              <p className="text-xs text-mut">Uses the OpenAI-compatible provider adapter at `https://www.prorouter.in/v1`.</p>
            </div>
            <CopyButton value={OPENCODE_CONFIG} label="Copy OpenCode config" />
          </div>
          <pre className="overflow-x-auto p-5 font-mono text-xs leading-relaxed text-fg">{OPENCODE_CONFIG}</pre>
        </div>

        <div className="rounded-xl border border-line bg-panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-line bg-panel2 px-5 py-3">
            <div>
              <h2 className="text-sm font-semibold text-fg">Claude Code CLI</h2>
              <p className="text-xs text-mut">Uses ProRouter&apos;s Anthropic-compatible `/v1/messages` bridge.</p>
            </div>
            <CopyButton value={CLAUDE_CODE_ENV} label="Copy shell commands" />
          </div>
          <pre className="overflow-x-auto p-5 font-mono text-xs leading-relaxed text-fg">{CLAUDE_CODE_ENV}</pre>
        </div>

        <div className="rounded-xl border border-line bg-panel2 p-5 text-xs space-y-2 text-mut">
          <h3 className="text-sm font-semibold text-fg">Cline, Kilo Code, Cursor &amp; Aider</h3>
          <p>
            Select <strong className="text-fg">OpenAI Compatible</strong> as the API provider, set Base URL to{" "}
            <code className="rounded border border-line bg-panel px-1.5 py-0.5 font-mono text-fg">https://www.prorouter.in/v1</code>, paste your ProRouter API key, and enter any model slug from{" "}
            <Link href="/coding-models" className="text-accent hover:underline font-medium">Coding Models</Link>.
          </p>
        </div>
      </div>
    </PublicShell>
  );
}
