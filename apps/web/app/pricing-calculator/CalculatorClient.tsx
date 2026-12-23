"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ModelSummary } from "@/lib/server-api";
import { cx } from "@/lib/api";

interface CalculatorClientProps {
  models: ModelSummary[];
  usdToInrRate: number;
  freeSlugs: string[];
}

export function CalculatorClient({ models, usdToInrRate, freeSlugs }: CalculatorClientProps) {
  const freeSet = useMemo(() => new Set(freeSlugs), [freeSlugs]);
  const [selectedSlug, setSelectedSlug] = useState(models[0]?.slug || "deepseek-v4.1-flash");
  const [monthlyInputMillions, setMonthlyInputMillions] = useState<number>(5);
  const [monthlyOutputMillions, setMonthlyOutputMillions] = useState<number>(2);
  const [currency, setCurrency] = useState<"INR" | "USD">("INR");

  const model = useMemo(
    () => models.find((m) => m.slug === selectedSlug) ?? models[0],
    [models, selectedSlug]
  );

  const paisePerUsd = Math.max(100, usdToInrRate * 100);
  const inputInrPerM = model ? model.pricing.inputPerMillion / 100 : 0;
  const outputInrPerM = model ? model.pricing.outputPerMillion / 100 : 0;
  const inputUsdPerM = model?.customerPricingUsd?.inputPerMillion ?? (model ? model.pricing.inputPerMillion / paisePerUsd : 0);
  const outputUsdPerM = model?.customerPricingUsd?.outputPerMillion ?? (model ? model.pricing.outputPerMillion / paisePerUsd : 0);

  const totalTokensMillions = monthlyInputMillions + monthlyOutputMillions;
  const isFreeEligible = model ? freeSet.has(model.slug) : false;
  // Daily 1M tokens = up to 30M tokens/month if evenly distributed; cap daily allowance strictly at 1M/day
  const meteredInputM = monthlyInputMillions;
  const meteredOutputM = monthlyOutputMillions;

  const estimatedInr = meteredInputM * inputInrPerM + meteredOutputM * outputInrPerM;
  const estimatedUsd = meteredInputM * inputUsdPerM + meteredOutputM * outputUsdPerM;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-7 rounded-xl border border-line bg-panel p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-fg">Workload Parameters</h2>
          <div className="inline-flex rounded-lg border border-line bg-panel2 p-1">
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

        <div>
          <label htmlFor="calc-model" className="block text-xs font-medium text-mut mb-1.5">
            Target Model
          </label>
          <select
            id="calc-model"
            value={selectedSlug}
            onChange={(e) => setSelectedSlug(e.target.value)}
            className="w-full rounded-lg border border-line bg-panel2 px-3 py-2 text-sm text-fg focus:outline-hidden"
          >
            {models.map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.name} ({m.providerName})
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="calc-in" className="block text-xs font-medium text-mut mb-1.5">
              Monthly Input Tokens (Millions)
            </label>
            <input
              id="calc-in"
              type="number"
              min={0}
              step={0.5}
              value={monthlyInputMillions}
              onChange={(e) => setMonthlyInputMillions(Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded-lg border border-line bg-panel2 px-3 py-2 font-mono text-sm text-fg focus:outline-hidden"
            />
          </div>
          <div>
            <label htmlFor="calc-out" className="block text-xs font-medium text-mut mb-1.5">
              Monthly Output Tokens (Millions)
            </label>
            <input
              id="calc-out"
              type="number"
              min={0}
              step={0.5}
              value={monthlyOutputMillions}
              onChange={(e) => setMonthlyOutputMillions(Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded-lg border border-line bg-panel2 px-3 py-2 font-mono text-sm text-fg focus:outline-hidden"
            />
          </div>
        </div>

        {model && (
          <div className="rounded-lg border border-line bg-panel2 p-4 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-mut">Published Input Rate / 1M</span>
              <span className="font-mono font-semibold text-fg">
                {currency === "INR" ? `₹${inputInrPerM.toFixed(2)}` : `$${inputUsdPerM.toFixed(2)}`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-mut">Published Output Rate / 1M</span>
              <span className="font-mono font-semibold text-fg">
                {currency === "INR" ? `₹${outputInrPerM.toFixed(2)}` : `$${outputUsdPerM.toFixed(2)}`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-mut">Total Monthly Token Volume</span>
              <span className="font-mono text-fg">{totalTokensMillions.toFixed(1)}M tokens</span>
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-5 rounded-xl border border-line bg-panel2 p-6 flex flex-col justify-between space-y-5">
        <div className="space-y-4">
          <div className="font-mono text-[11px] uppercase tracking-wider text-mut2">
            Estimated Metered Spend
          </div>
          <div className="font-mono text-4xl font-semibold text-fg tabular-nums">
            {currency === "INR" ? `₹${estimatedInr.toFixed(2)}` : `$${estimatedUsd.toFixed(2)}`}
            <span className="text-sm font-normal text-mut"> / month</span>
          </div>

          {isFreeEligible ? (
            <div className="rounded-lg border border-accent/35 bg-accent/10 p-3 text-xs text-fg leading-relaxed">
              <strong>Free Tier Note:</strong> {model?.name} is included in ProRouter&apos;s 1,000,000 tokens/day shared free tier. Workloads under 1M tokens/day cost ₹0.00; only spillover beyond the daily allowance is metered at the published rate above.
            </div>
          ) : (
            <div className="rounded-lg border border-line bg-panel p-3 text-xs text-mut leading-relaxed">
              Wallet credits start at ₹1 via Razorpay UPI/cards and never expire. For eligible text models, monthly combo allowances are billed strictly from your plan bucket first.
            </div>
          )}
        </div>

        <div className="space-y-2.5 pt-2">
          <Link
            href="/pricing"
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-semibold text-accent-ink hover:bg-accent2 transition-colors"
          >
            <span>Compare Plans &amp; Recharge from ₹1</span>
            <ArrowRight className="size-3.5" />
          </Link>
          <Link
            href={`/models/${encodeURIComponent(model?.slug || "")}`}
            className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-line bg-panel px-4 text-xs font-medium text-fg hover:bg-panel2 transition-colors"
          >
            Inspect {model?.name} specs
          </Link>
        </div>
      </div>
    </div>
  );
}
