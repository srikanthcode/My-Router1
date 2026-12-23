"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Minus, Play, Plus, X } from "lucide-react";
import type { ModelSummary } from "@/lib/server-api";
import { compactNumber } from "@/lib/server-api";
import { cx } from "@/lib/api";

interface CompareClientProps {
  models: ModelSummary[];
  initialSlugs: string[];
  usdToInrRate: number;
  freeSlugs: string[];
  providerCount: number;
}

export function CompareClient({
  models,
  initialSlugs,
  usdToInrRate,
  freeSlugs,
}: CompareClientProps) {
  const freeSet = useMemo(() => new Set(freeSlugs), [freeSlugs]);
  const [currency, setCurrency] = useState<"INR" | "USD">("INR");
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(() => {
    const valid = initialSlugs.filter((s) => models.some((m) => m.slug === s));
    return valid.length > 0 ? valid : models.slice(0, 3).map((m) => m.slug);
  });

  const selectedModels = useMemo(
    () =>
      selectedSlugs
        .map((s) => models.find((m) => m.slug === s))
        .filter((m): m is ModelSummary => Boolean(m)),
    [selectedSlugs, models]
  );

  const paisePerUsd = Math.max(100, usdToInrRate * 100);

  const addSlug = (slug: string) => {
    if (!slug || selectedSlugs.includes(slug) || selectedSlugs.length >= 4) return;
    setSelectedSlugs((prev) => [...prev, slug]);
  };

  const removeSlug = (slug: string) => {
    setSelectedSlugs((prev) => prev.filter((s) => s !== slug));
  };

  const formatRate = (paise: number, usdOverride?: number) => {
    if (currency === "INR") return `₹${(paise / 100).toFixed(2)}`;
    const usd = usdOverride ?? paise / paisePerUsd;
    return `$${usd.toFixed(2)}`;
  };

  const capBadge = (supported?: boolean) =>
    supported ? (
      <span className="inline-flex items-center gap-1 text-good font-medium">
        <Check className="size-3.5" /> Yes
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 text-mut2">
        <Minus className="size-3.5" /> No
      </span>
    );

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-line bg-panel p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-mut">Selected ({selectedModels.length}/4):</span>
          {selectedModels.map((m) => (
            <span
              key={m.slug}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-panel2 px-2.5 py-1 text-xs font-medium text-fg"
            >
              {m.name}
              {selectedModels.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeSlug(m.slug)}
                  aria-label={`Remove ${m.name}`}
                  className="text-mut hover:text-fg cursor-pointer"
                >
                  <X className="size-3" />
                </button>
              )}
            </span>
          ))}
          {selectedModels.length < 4 && (
            <div className="inline-flex items-center gap-1">
              <Plus className="size-3.5 text-mut" />
              <select
                value=""
                onChange={(e) => addSlug(e.target.value)}
                aria-label="Add model to comparison"
                className="rounded-lg border border-line bg-panel2 px-2.5 py-1 text-xs text-fg focus:outline-hidden cursor-pointer"
              >
                <option value="">Add model…</option>
                {models
                  .filter((m) => !selectedSlugs.includes(m.slug))
                  .map((m) => (
                    <option key={m.slug} value={m.slug}>
                      {m.name} ({m.providerName})
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>

        <div className="inline-flex rounded-lg border border-line bg-panel2 p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setCurrency("INR")}
            className={cx(
              "rounded-md px-3 py-1 text-xs font-semibold cursor-pointer",
              currency === "INR" ? "bg-accent text-accent-ink" : "text-mut hover:text-fg"
            )}
          >
            INR (₹)
          </button>
          <button
            type="button"
            onClick={() => setCurrency("USD")}
            className={cx(
              "rounded-md px-3 py-1 text-xs font-semibold cursor-pointer",
              currency === "USD" ? "bg-accent text-accent-ink" : "text-mut hover:text-fg"
            )}
          >
            USD ($)
          </button>
        </div>
      </div>

      {/* Comparison Matrix */}
      <div className="rounded-xl border border-line bg-panel overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse min-w-[640px]">
          <thead>
            <tr className="border-b border-line bg-panel2">
              <th className="py-3.5 px-4 font-mono text-[11px] uppercase tracking-wider text-mut2 w-48">
                Specification
              </th>
              {selectedModels.map((m) => (
                <th key={m.slug} className="py-3.5 px-4 align-top">
                  <Link href={`/models/${m.slug}`} className="text-sm font-semibold text-fg hover:text-accent">
                    {m.name}
                  </Link>
                  <div className="mt-0.5 font-mono text-[11px] font-normal text-mut2">
                    {m.canonicalModelId || m.slug}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            <tr>
              <td className="py-3 px-4 font-medium text-mut">Inference Provider</td>
              {selectedModels.map((m) => (
                <td key={m.slug} className="py-3 px-4 text-fg">{m.providerName}</td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-4 font-medium text-mut">Free Tier Eligibility</td>
              {selectedModels.map((m) => (
                <td key={m.slug} className="py-3 px-4">
                  {freeSet.has(m.slug) ? (
                    <span className="rounded bg-accent/15 border border-accent/30 px-2 py-0.5 text-[11px] font-semibold text-accent">
                      1M Tokens / Day
                    </span>
                  ) : (
                    <span className="text-mut">Metered / Plan</span>
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-4 font-medium text-mut">Input Price / 1M Tokens</td>
              {selectedModels.map((m) => (
                <td key={m.slug} className="py-3 px-4 font-mono font-semibold tabular-nums text-fg">
                  {formatRate(m.pricing.inputPerMillion, m.customerPricingUsd?.inputPerMillion)}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-4 font-medium text-mut">Output Price / 1M Tokens</td>
              {selectedModels.map((m) => (
                <td key={m.slug} className="py-3 px-4 font-mono font-semibold tabular-nums text-fg">
                  {formatRate(m.pricing.outputPerMillion, m.customerPricingUsd?.outputPerMillion)}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-4 font-medium text-mut">Context Window</td>
              {selectedModels.map((m) => (
                <td key={m.slug} className="py-3 px-4 font-mono tabular-nums text-fg">
                  {compactNumber(m.contextWindow)} tokens
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-4 font-medium text-mut">Max Output Tokens</td>
              {selectedModels.map((m) => (
                <td key={m.slug} className="py-3 px-4 font-mono tabular-nums text-fg">
                  {m.maxOutputTokens ? `${compactNumber(m.maxOutputTokens)} tokens` : "Unknown"}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-4 font-medium text-mut">Streaming (SSE)</td>
              {selectedModels.map((m) => (
                <td key={m.slug} className="py-3 px-4">{capBadge(m.capabilities?.streaming)}</td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-4 font-medium text-mut">Tool Calling</td>
              {selectedModels.map((m) => (
                <td key={m.slug} className="py-3 px-4">{capBadge(m.capabilities?.toolCalls)}</td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-4 font-medium text-mut">Reasoning</td>
              {selectedModels.map((m) => (
                <td key={m.slug} className="py-3 px-4">{capBadge(m.capabilities?.reasoning)}</td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-4 font-medium text-mut">Vision / Multimodal</td>
              {selectedModels.map((m) => (
                <td key={m.slug} className="py-3 px-4">{capBadge(m.capabilities?.vision)}</td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-4 font-medium text-mut">Structured Outputs (JSON)</td>
              {selectedModels.map((m) => (
                <td key={m.slug} className="py-3 px-4">{capBadge(m.capabilities?.structuredOutputs)}</td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-4 font-medium text-mut">Playground</td>
              {selectedModels.map((m) => (
                <td key={m.slug} className="py-3 px-4">
                  <Link
                    href={`/chat?model=${encodeURIComponent(m.slug)}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel2 px-3 py-1.5 text-xs font-medium text-fg hover:border-accent/50 hover:text-accent"
                  >
                    <Play className="size-3" />
                    Test model
                  </Link>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
