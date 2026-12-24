"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Brain,
  Check,
  Code2,
  Copy,
  Eye,
  GitCompare,
  Play,
  Search,
  SlidersHorizontal,
  Terminal,
  X,
  Zap,
} from "lucide-react";
import type { ModelSummary, ProviderSummary } from "@/lib/server-api";
import { compactNumber } from "@/lib/server-api";
import { DEFAULT_USD_TO_INR_RATE } from "@/lib/pricing-engine";
import { cx } from "@/lib/api";
import { Badge, Button, Modal } from "@/components/ui";

interface ModelsTableProps {
  initialModels: ModelSummary[];
  initialProviders?: ProviderSummary[];
  initialCurrency?: "INR" | "USD";
  initialCategory?: string;
  initialQuery?: string;
  usdToInrRate?: number;
  freeEligibleSlugs?: string[];
}

const CATEGORY_TABS = [
  { key: "", label: "All Curated Models" },
  { key: "coding", label: "Coding & Agentic" },
  { key: "text", label: "Text & General Chat" },
  { key: "reasoning", label: "Deep Reasoning & Math" },
  { key: "fast", label: "Fast & Low-Latency" },
  { key: "vision", label: "Vision & Multimodal" },
  { key: "long_context", label: "Long-Context & Multilingual" },
];

export function ModelsTable({
  initialModels,
  initialProviders = [],
  initialCurrency = "INR",
  initialCategory = "",
  initialQuery = "",
  usdToInrRate = DEFAULT_USD_TO_INR_RATE,
  freeEligibleSlugs = ["deepseek-v4.1-flash", "qwen3.8-27b"],
}: ModelsTableProps) {
  const paisePerUsd = Math.max(100, usdToInrRate * 100);
  const freeSet = useMemo(() => new Set(freeEligibleSlugs), [freeEligibleSlugs]);
  const dailyFreeCount = useMemo(
    () => initialModels.filter((m) => freeSet.has(m.slug)).length,
    [initialModels, freeSet],
  );
  const [currency, setCurrency] = useState<"INR" | "USD">(initialCurrency);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [tierFilter, setTierFilter] = useState<"all" | "promo_free" | "paid">("all");
  const [selectedProvider, setSelectedProvider] = useState<string>("");
  const [selectedCapability, setSelectedCapability] = useState<string>("");
  const [sortBy, setSortBy] = useState<"rank" | "score" | "lowest_input" | "lowest_output" | "highest_context" | "alphabetical">("rank");
  const [pageSize, setPageSize] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [curlModel, setCurlModel] = useState<ModelSummary | null>(null);
  const [curlCopied, setCurlCopied] = useState(false);
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);

  const toggleCompare = (slug: string) => {
    setCompareSlugs((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= 4) return [...prev.slice(1), slug];
      return [...prev, slug];
    });
  };

  // Compute unique providers for dropdown filter
  const uniqueProviders = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of initialModels) {
      if (m.providerSlug && m.providerName) {
        map.set(m.providerSlug, m.providerName);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [initialModels]);

  // Filter and sort models
  const filteredModels = useMemo(() => {
    return initialModels.filter((m) => {
      // 1. Text search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = m.name.toLowerCase().includes(q);
        const matchesSlug = m.slug.toLowerCase().includes(q);
        const matchesDesc = m.description.toLowerCase().includes(q);
        const matchesProvider = m.providerName?.toLowerCase().includes(q) || m.providerSlug?.toLowerCase().includes(q);
        const matchesCanonical = m.canonicalModelId?.toLowerCase().includes(q);
        if (!matchesName && !matchesSlug && !matchesDesc && !matchesProvider && !matchesCanonical) {
          return false;
        }
      }

      // 2. Category
      if (selectedCategory && m.category !== selectedCategory) {
        return false;
      }

      // 3. Provider
      if (selectedProvider && m.providerSlug !== selectedProvider && m.providerName?.toLowerCase() !== selectedProvider.toLowerCase()) {
        return false;
      }

      // 4. Capability filter
      if (selectedCapability) {
        if (selectedCapability === "reasoning" && !m.capabilities?.reasoning) return false;
        if (selectedCapability === "vision" && !m.capabilities?.vision) return false;
        if (selectedCapability === "toolCalls" && !m.capabilities?.toolCalls) return false;
        if (selectedCapability === "streaming" && !m.capabilities?.streaming) return false;
      }

      // 5. Tier filter
      const isDailyFree = freeSet.has(m.slug);
      if (tierFilter === "promo_free" && !isDailyFree) return false;
      if (tierFilter === "paid" && isDailyFree) return false;

      return true;
    }).sort((a, b) => {
      const isPromoA = freeSet.has(a.slug);
      const isPromoB = freeSet.has(b.slug);

      // Keep designated daily free models prioritized on default sort
      if (sortBy === "rank") {
        if (isPromoA && !isPromoB) return -1;
        if (!isPromoA && isPromoB) return 1;
        return a.rank - b.rank;
      }
      if (sortBy === "score") {
        const scoreA = a.benchmarks?.[0]?.score ?? a.rating ?? 0;
        const scoreB = b.benchmarks?.[0]?.score ?? b.rating ?? 0;
        return scoreB - scoreA;
      }
      if (sortBy === "lowest_input") {
        const inA = a.customerPricingUsd?.inputPerMillion ?? (a.pricing.inputPerMillion / paisePerUsd);
        const inB = b.customerPricingUsd?.inputPerMillion ?? (b.pricing.inputPerMillion / paisePerUsd);
        return inA - inB;
      }
      if (sortBy === "lowest_output") {
        const outA = a.customerPricingUsd?.outputPerMillion ?? (a.pricing.outputPerMillion / paisePerUsd);
        const outB = b.customerPricingUsd?.outputPerMillion ?? (b.pricing.outputPerMillion / paisePerUsd);
        return outA - outB;
      }
      if (sortBy === "highest_context") {
        return b.contextWindow - a.contextWindow;
      }
      if (sortBy === "alphabetical") {
        return a.name.localeCompare(b.name);
      }
      return 0;
    });
  }, [initialModels, searchQuery, selectedCategory, selectedProvider, selectedCapability, tierFilter, sortBy, paisePerUsd, freeSet]);

  // Pagination calculation
  const totalItems = filteredModels.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const paginatedModels = useMemo(() => {
    if (pageSize >= 500) return filteredModels;
    const start = (currentPage - 1) * pageSize;
    return filteredModels.slice(start, start + pageSize);
  }, [filteredModels, currentPage, pageSize]);

  const handleCategoryChange = (cat: string) => {
    setSelectedCategory(cat);
    setCurrentPage(1);
  };

  const handleTierChange = (tier: "all" | "promo_free" | "paid") => {
    setTierFilter(tier);
    setCurrentPage(1);
  };

  const copyToClipboard = (text: string, id: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const getCurlSnippet = (modelId: string) => {
    return `curl https://www.prorouter.in/v1/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $PROROUTER_API_KEY" \\
  -d '{
    "model": "${modelId}",
    "messages": [
      {"role": "user", "content": "Hello ProRouter!"}
    ]
  }'`;
  };

  return (
    <div className="space-y-6">
      {/* ── Search, Controls & Filters Bar ── */}
      <div className="rounded-2xl border border-line/80 bg-panel/90 p-4 shadow-sm backdrop-blur-xs space-y-4">
        {/* Top Search & Primary Controls */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-mut2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search models by official name, canonical ID, provider, or capability…"
              className="w-full rounded-xl border border-line bg-panel2/60 pl-10 pr-4 py-2.5 text-xs sm:text-sm text-fg placeholder:text-mut2 focus:outline-hidden focus:border-accent/80 transition-colors font-mono"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-mut hover:text-fg font-mono"
              >
                Clear
              </button>
            )}
          </div>

          {/* Currency Toggle & Quick Sort */}
          <div className="flex items-center gap-2.5 shrink-0 self-end lg:self-auto">
            {/* Currency Switcher */}
            <div className="inline-flex rounded-xl border border-line bg-panel2/80 p-1 shadow-inner">
              <button
                type="button"
                onClick={() => setCurrency("INR")}
                className={cx(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 cursor-pointer",
                  currency === "INR"
                    ? "bg-accent text-accent-ink shadow-xs"
                    : "text-mut hover:text-fg"
                )}
              >
                INR (₹)
              </button>
              <button
                type="button"
                onClick={() => setCurrency("USD")}
                className={cx(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 cursor-pointer",
                  currency === "USD"
                    ? "bg-accent text-accent-ink shadow-xs"
                    : "text-mut hover:text-fg"
                )}
              >
                USD ($)
              </button>
            </div>

            {/* Sort Selector */}
            <div className="flex items-center gap-1.5 bg-panel2/80 border border-line rounded-xl px-2.5 py-1.5">
              <SlidersHorizontal className="size-3.5 text-mut2" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-transparent text-xs font-medium text-fg focus:outline-hidden cursor-pointer"
              >
                <option value="rank" className="bg-panel text-fg">Rank (Default)</option>
                <option value="score" className="bg-panel text-fg">Intelligence Score</option>
                <option value="lowest_input" className="bg-panel text-fg">Lowest Input Price</option>
                <option value="lowest_output" className="bg-panel text-fg">Lowest Output Price</option>
                <option value="highest_context" className="bg-panel text-fg">Highest Context</option>
                <option value="alphabetical" className="bg-panel text-fg">Alphabetical</option>
              </select>
            </div>
          </div>
        </div>

        {/* Filters Row: Tier, Provider, Capability, Page Size */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line/50">
          <div className="flex flex-wrap items-center gap-2">
            {/* Entitlement Filter */}
            <div className="inline-flex rounded-lg border border-line bg-panel2/50 p-0.5">
              <button
                onClick={() => handleTierChange("all")}
                className={cx(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                  tierFilter === "all"
                    ? "bg-accent text-accent-ink shadow-xs font-semibold"
                    : "text-mut hover:text-fg"
                )}
              >
                All Models ({initialModels.length})
              </button>
              <button
                onClick={() => handleTierChange("promo_free")}
                className={cx(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                  tierFilter === "promo_free"
                    ? "bg-accent text-accent-ink shadow-xs"
                    : "text-accent hover:bg-accent/10"
                )}
              >
                1M Free/Day ({dailyFreeCount})
              </button>
              <button
                onClick={() => handleTierChange("paid")}
                className={cx(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                  tierFilter === "paid"
                    ? "bg-accent text-accent-ink shadow-xs font-semibold"
                    : "text-mut hover:text-fg"
                )}
              >
                Paid ({Math.max(initialModels.length - dailyFreeCount, 0)})
              </button>
            </div>

            {/* Capability Filter */}
            <select
              value={selectedCapability}
              onChange={(e) => {
                setSelectedCapability(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg border border-line bg-panel2/60 px-2.5 py-1 text-xs text-fg focus:outline-hidden cursor-pointer"
            >
              <option value="">All Capabilities</option>
              <option value="reasoning" className="bg-panel text-fg">Reasoning</option>
              <option value="toolCalls" className="bg-panel text-fg">Tool Calling</option>
              <option value="vision" className="bg-panel text-fg">Vision / Multimodal</option>
              <option value="streaming" className="bg-panel text-fg">Streaming</option>
            </select>
          </div>

          {/* Model Count & Page Sizer */}
          <div className="flex items-center gap-3 text-xs text-mut">
            <span>
              Showing <strong className="text-fg font-mono">{filteredModels.length}</strong> models
            </span>
            <div className="flex items-center gap-1 border border-line rounded-lg bg-panel2/60 px-2 py-0.5">
              <span className="text-[11px] text-mut2">Page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-transparent text-xs font-mono text-fg cursor-pointer focus:outline-hidden"
              >
                <option value={25} className="bg-panel text-fg">25</option>
                <option value={50} className="bg-panel text-fg">50</option>
                <option value={100} className="bg-panel text-fg">100</option>
                <option value={600} className="bg-panel text-fg">All ({initialModels.length})</option>
              </select>
            </div>
          </div>
        </div>

        {/* Category Horizontal Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {CATEGORY_TABS.map((cat) => {
            const isActive = selectedCategory === cat.key;
            return (
              <button
                key={cat.key || "all"}
                onClick={() => handleCategoryChange(cat.key)}
                className={cx(
                  "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors shrink-0 cursor-pointer",
                  isActive
                    ? "bg-accent text-accent-ink font-semibold shadow-xs"
                    : "bg-panel2/80 text-mut hover:text-fg hover:bg-panel2 border border-line/60"
                )}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compare selection bar */}
      {compareSlugs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <GitCompare className="size-4 text-accent shrink-0" />
            <span className="font-medium text-fg">Compare ({compareSlugs.length}/4):</span>
            {compareSlugs.map((slug) => (
              <span
                key={slug}
                className="inline-flex items-center gap-1 rounded-md border border-line bg-panel px-2 py-0.5 font-mono text-[11px] text-fg"
              >
                {slug}
                <button
                  type="button"
                  onClick={() => toggleCompare(slug)}
                  aria-label={`Remove ${slug} from comparison`}
                  className="text-mut hover:text-fg cursor-pointer"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareSlugs([])}
              className="text-mut hover:text-fg font-medium cursor-pointer"
            >
              Clear
            </button>
            <Link
              href={`/compare?models=${compareSlugs.join(",")}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink hover:bg-accent2 transition-colors"
            >
              <span>Compare selected</span>
              <ArrowRight className="size-3" />
            </Link>
          </div>
        </div>
      )}

      {/* Mobile Card List (< md) */}
      <div className="md:hidden space-y-3">
        {paginatedModels.length === 0 ? (
          <div className="rounded-xl border border-line bg-panel p-6 text-center text-xs text-mut">
            No models found matching your filters.
          </div>
        ) : (
          paginatedModels.map((m) => {
            const isLaunchOffer = m.slug === "deepseek-v4.1-flash-1214-free";
            const isDailyFree = !isLaunchOffer && freeSet.has(m.slug);
            const canonicalId = m.canonicalModelId || m.slug;
            const inputUsd = m.customerPricingUsd?.inputPerMillion ?? (m.pricing.inputPerMillion / paisePerUsd);
            const outputUsd = m.customerPricingUsd?.outputPerMillion ?? (m.pricing.outputPerMillion / paisePerUsd);
            const inputInr = m.pricing.inputPerMillion / 100;
            const outputInr = m.pricing.outputPerMillion / 100;
            const inStr = currency === "INR" ? `₹${inputInr.toFixed(2)}` : `$${inputUsd.toFixed(2)}`;
            const outStr = currency === "INR" ? `₹${outputInr.toFixed(2)}` : `$${outputUsd.toFixed(2)}`;
            const isCompared = compareSlugs.includes(m.slug);

            return (
              <div
                key={`mob-${m.slug}`}
                className={cx(
                  "rounded-xl border border-line bg-panel p-4 space-y-3",
                  isDailyFree && "border-l-2 border-l-accent"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link href={`/models/${m.slug}`} className="font-semibold text-sm text-fg hover:text-accent">
                        {m.name}
                      </Link>
                      {isLaunchOffer ? (
                        <span className="rounded bg-accent/15 border border-accent/30 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                          ₹1 Launch Offer
                        </span>
                      ) : isDailyFree && (
                        <span className="rounded bg-accent/15 border border-accent/30 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                          1M Free / Day
                        </span>
                      )}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-mut truncate">
                      {canonicalId}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCompare(m.slug)}
                    className={cx(
                      "rounded-md border px-2 py-1 text-[11px] font-medium shrink-0 cursor-pointer",
                      isCompared ? "border-accent bg-accent/15 text-accent" : "border-line bg-panel2 text-mut"
                    )}
                  >
                    {isCompared ? "Added" : "Compare"}
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs border-t border-line/60 pt-2.5">
                  <div>
                    <div className="text-[11px] text-mut2">Pricing / 1M</div>
                    <div className="font-mono font-semibold text-fg tabular-nums">
                      {isLaunchOffer ? "₹1 / month · Unlimited" : isDailyFree ? (currency === "INR" ? "₹0.00" : "$0.00") : `${inStr} / ${outStr}`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-mut2">Context</div>
                    <div className="font-mono text-fg">{compactNumber(m.contextWindow)}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    {isLaunchOffer && (
                      <Link
                        href="/dashboard/subscriptions?plan=deepseek-launch-1"
                        className="rounded bg-accent px-2 py-1 text-[11px] font-semibold text-accent-ink hover:bg-accent2"
                      >
                        Pay ₹1
                      </Link>
                    )}
                    <Link href={`/chat?model=${m.slug}`} className="text-xs font-medium text-accent hover:underline">
                      Open in Playground
                    </Link>
                  </div>
                  <Link href={`/models/${m.slug}`} className="text-xs font-medium text-fg hover:text-accent">
                    Model details →
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ── Structured Desktop Data Table ── */}
      <div className="hidden md:block rounded-xl border border-line bg-panel shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line bg-panel2 text-[11px] font-mono uppercase tracking-wider text-mut2">
                <th scope="col" className="py-3 px-3 w-12 text-center">#</th>
                <th scope="col" className="py-3 px-4 min-w-[260px]">Model &amp; Canonical ID</th>
                <th scope="col" className="py-3 px-4 min-w-[190px]">
                  Pricing / 1M Tokens
                  <span className="block text-[10px] lowercase text-mut normal-case font-sans">
                    {currency === "INR" ? "Input / Output (₹ INR)" : "Input / Output ($ USD)"}
                  </span>
                </th>
                <th scope="col" className="py-3 px-3 min-w-[90px] text-center">Context</th>
                <th scope="col" className="py-3 px-3 min-w-[130px]">Capabilities</th>
                <th scope="col" className="py-3 px-3 min-w-[85px] text-center">Status</th>
                <th scope="col" className="py-3 px-4 w-40 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60 text-xs">
              {paginatedModels.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-mut">
                    <p className="text-sm font-medium text-fg">No models found matching your filters.</p>
                    <p className="text-xs text-mut2 mt-1">Try clearing your search terms or selecting another category.</p>
                    <button
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedCategory("");
                        setTierFilter("all");
                        setSelectedProvider("");
                        setSelectedCapability("");
                      }}
                      className="mt-3 inline-flex items-center gap-1.5 text-xs text-accent hover:underline font-medium"
                    >
                      Reset all filters
                    </button>
                  </td>
                </tr>
              ) : (
                paginatedModels.map((m, idx) => {
                  const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                  const isLaunchOffer = m.slug === "deepseek-v4.1-flash-1214-free";
                  const isDailyFree = !isLaunchOffer && freeSet.has(m.slug);
                  const canonicalId = m.canonicalModelId || m.slug;
                  const isCompared = compareSlugs.includes(m.slug);

                  // Extract prices
                  const inputUsd = m.customerPricingUsd?.inputPerMillion ?? (m.pricing.inputPerMillion / paisePerUsd);
                  const outputUsd = m.customerPricingUsd?.outputPerMillion ?? (m.pricing.outputPerMillion / paisePerUsd);
                  const cachedUsd = m.customerPricingUsd?.cachedInputPerMillion ?? (inputUsd * 0.5);
                  const inputInr = (m.pricing.inputPerMillion / 100);
                  const outputInr = (m.pricing.outputPerMillion / 100);
                  const cachedInr = (inputInr * 0.5);

                  // Formatting display string
                  const formattedInPrice = currency === "INR" ? `₹${inputInr.toFixed(2)}` : `$${inputUsd.toFixed(2)}`;
                  const formattedOutPrice = currency === "INR" ? `₹${outputInr.toFixed(2)}` : `$${outputUsd.toFixed(2)}`;
                  const formattedCachedPrice = currency === "INR" ? `₹${cachedInr.toFixed(2)}` : `$${cachedUsd.toFixed(2)}`;
                  const secondaryInPrice = currency === "INR" ? `$${inputUsd.toFixed(2)}` : `₹${inputInr.toFixed(2)}`;
                  const secondaryOutPrice = currency === "INR" ? `$${outputUsd.toFixed(2)}` : `₹${outputInr.toFixed(2)}`;

                  return (
                    <tr
                      key={m.slug}
                      className={cx(
                        "group hover:bg-panel2/60 transition-colors duration-150",
                        isDailyFree && "bg-accent/[0.04] border-l-2 border-l-accent"
                      )}
                    >
                      {/* 1. Rank Column */}
                      <td className="py-3 px-3 text-center font-mono text-[11px] text-mut2">
                        {globalIdx}
                      </td>

                      {/* 2. Model & Canonical ID */}
                      <td className="py-3 px-4">
                        <div className="flex items-start gap-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={`/models/${m.slug}`}
                                className="font-semibold text-fg hover:text-accent transition-colors duration-150 text-[13.5px]"
                              >
                                {m.name}
                              </Link>

                              {/* Daily Free / Launch Offer Badge */}
                              {isLaunchOffer ? (
                                <span className="inline-flex items-center rounded bg-accent/15 border border-accent/35 px-1.5 py-0.5 text-[10px] font-semibold text-accent tracking-wide">
                                  ₹1 / month · Launch Offer
                                </span>
                              ) : isDailyFree && (
                                <span className="inline-flex items-center rounded bg-accent/15 border border-accent/35 px-1.5 py-0.5 text-[10px] font-semibold text-accent tracking-wide">
                                  1M Free / Day
                                </span>
                              )}
                            </div>

                            {/* Canonical ID with 1-Click Copy */}
                            <div className="flex items-center gap-1.5 mt-1">
                              <button
                                onClick={() => copyToClipboard(canonicalId, `copy-${m.slug}`)}
                                title="Click to copy canonical model ID"
                                className="group/copy inline-flex items-center gap-1 font-mono text-[11px] text-mut hover:text-fg transition-colors rounded px-1 py-0.5 hover:bg-panel2 border border-transparent hover:border-line cursor-pointer"
                              >
                                <span>{canonicalId}</span>
                                {copiedId === `copy-${m.slug}` ? (
                                  <Check className="size-3 text-good" />
                                ) : (
                                  <Copy className="size-3 opacity-0 group-hover/copy:opacity-100 transition-opacity text-mut2" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 3. Pricing / 1M Tokens */}
                      <td className="py-3 px-4">
                        {isLaunchOffer ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-accent font-mono text-[13px]">
                                ₹1 / month
                              </span>
                              <span className="rounded bg-good/15 text-good px-1 py-0.2 text-[9.5px] font-bold">
                                Unlimited
                              </span>
                            </div>
                            <div className="text-[10px] text-mut font-mono">
                              Limited-time launch offer · this month
                            </div>
                          </div>
                        ) : isDailyFree ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-accent font-mono text-[13px]">
                                {currency === "INR" ? "₹0.00" : "$0.00"}
                              </span>
                              <span className="rounded bg-accent/20 text-accent px-1 py-0.2 text-[9.5px] font-bold">
                                1M / day
                              </span>
                            </div>
                            <div className="text-[10px] text-mut font-mono">
                              spillover: {formattedInPrice} in / {formattedOutPrice} out
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <div className="flex items-baseline gap-1.5 font-mono text-[12.5px] font-semibold text-fg tabular-nums">
                              <span className="text-fg">{formattedInPrice}</span>
                              <span className="text-mut2 text-[10.5px] font-normal">in</span>
                              <span className="text-mut2">/</span>
                              <span className="text-fg">{formattedOutPrice}</span>
                              <span className="text-mut2 text-[10.5px] font-normal">out</span>
                            </div>
                            <div className="text-[10px] text-mut2 flex items-center gap-1 font-mono">
                              <span className="text-accent/80">({secondaryInPrice} in / {secondaryOutPrice} out)</span>
                              <span>·</span>
                              <span>cached: {formattedCachedPrice}</span>
                            </div>
                          </div>
                        )}
                      </td>

                      {/* 4. Context Window */}
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center justify-center rounded-md bg-panel2/80 border border-line px-2 py-0.5 font-mono text-[11px] text-fg">
                          {compactNumber(m.contextWindow)}
                        </span>
                      </td>

                      {/* 5. Capabilities */}
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          {m.capabilities?.toolCalls && (
                            <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[9.5px] bg-good/15 text-good border border-good/30 font-medium">
                              <Code2 className="size-2.5 text-good" /> Agent Ready
                            </span>
                          )}
                          {m.capabilities?.reasoning && (
                            <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[9.5px] bg-panel2 text-fg border border-line">
                              <Brain className="size-2.5 text-accent" /> Reasoning
                            </span>
                          )}
                          {m.capabilities?.vision && (
                            <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[9.5px] bg-panel2 text-fg border border-line">
                              <Eye className="size-2.5 text-accent" /> Vision
                            </span>
                          )}
                          {m.capabilities?.streaming && (
                            <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[9.5px] bg-panel2 text-fg border border-line">
                              <Zap className="size-2.5 text-accent" /> Stream
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 6. Availability Status */}
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center gap-1 text-[11px] text-good font-mono">
                          <span className="size-1.5 rounded-full bg-good" />
                          Active
                        </span>
                      </td>

                      {/* 7. Action Column */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isLaunchOffer && (
                            <Link
                              href="/dashboard/subscriptions?plan=deepseek-launch-1"
                              className="inline-flex h-7 items-center rounded-lg bg-accent px-2 text-[11px] font-semibold text-accent-ink hover:bg-accent2 transition-colors whitespace-nowrap"
                            >
                              Pay ₹1
                            </Link>
                          )}
                          {/* Compare Toggle */}
                          <button
                            type="button"
                            onClick={() => toggleCompare(m.slug)}
                            title={isCompared ? "Remove from comparison" : "Add to comparison"}
                            className={cx(
                              "inline-flex size-7 items-center justify-center rounded-lg border transition-colors cursor-pointer",
                              isCompared
                                ? "border-accent bg-accent/15 text-accent"
                                : "border-line bg-panel2/80 text-mut hover:text-fg hover:border-line2"
                            )}
                          >
                            <GitCompare className="size-3" />
                          </button>

                          {/* Quick API Curl Modal Button */}
                          <button
                            onClick={() => {
                              setCurlModel(m);
                              setCurlCopied(false);
                            }}
                            title="View API curl example"
                            className="inline-flex size-7 items-center justify-center rounded-lg border border-line bg-panel2/80 text-mut hover:text-fg hover:border-line2 transition-colors cursor-pointer"
                          >
                            <Terminal className="size-3" />
                          </button>

                          {/* Playground Link */}
                          <Link
                            href={`/chat?model=${m.slug}`}
                            title="Test model in playground"
                            className="inline-flex size-7 items-center justify-center rounded-lg border border-line bg-panel2/80 text-mut hover:text-accent hover:border-accent/40 transition-colors cursor-pointer"
                          >
                            <Play className="size-3 fill-current" />
                          </Link>

                          {/* Detail Link */}
                          <Link
                            href={`/models/${m.slug}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-line bg-panel2 px-2 py-1 text-xs font-medium text-fg hover:border-accent/50 transition-colors cursor-pointer"
                          >
                            <span>View</span>
                            <ArrowRight className="size-3 text-mut2 group-hover:text-accent transition-colors" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ── Table Pagination Controls ── */}
        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-line bg-panel2/40 text-xs text-mut">
            <div>
              Showing <strong className="text-fg font-mono">{(currentPage - 1) * pageSize + 1}</strong> to{" "}
              <strong className="text-fg font-mono">{Math.min(currentPage * pageSize, totalItems)}</strong> of{" "}
              <strong className="text-fg font-mono">{totalItems}</strong> models
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="rounded-lg border border-line bg-panel2 px-3 py-1 font-medium text-fg disabled:opacity-40 disabled:pointer-events-none hover:bg-panel transition-colors cursor-pointer"
              >
                Previous
              </button>

              <span className="px-2 font-mono text-xs text-mut2">
                Page <strong className="text-fg">{currentPage}</strong> of <strong>{totalPages}</strong>
              </span>

              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="rounded-lg border border-line bg-panel2 px-3 py-1 font-medium text-fg disabled:opacity-40 disabled:pointer-events-none hover:bg-panel transition-colors cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── API Usage & Coding Agent Quickstart Modal ── */}
      <Modal
        open={!!curlModel}
        onClose={() => setCurlModel(null)}
        title={curlModel ? `Quickstart: ${curlModel.name}` : "Agent & API Quickstart"}
      >
        {curlModel && (
          <div className="space-y-4">
            <div>
              <p className="text-xs text-mut">
                Compatible with OpenAI and Anthropic SDK clients used by <strong className="text-fg">Cline, Kilo Code, Claude Code, Cursor, and Aider</strong>.
              </p>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-[11px] font-mono text-mut">Model Slug:</span>
                <code className="rounded bg-panel2 px-2 py-0.5 font-mono text-xs text-accent border border-line">
                  {curlModel.canonicalModelId || curlModel.slug}
                </code>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-fg">Cline / Kilo Code / Roo Code / OpenAI SDK:</div>
              <div className="rounded-xl border border-line bg-panel2/90 p-2.5 font-mono text-[11px] text-mut space-y-1">
                <div>Base URL: <span className="text-fg font-bold">https://www.prorouter.in/v1</span></div>
                <div>API Key:  <span className="text-fg font-bold">pro_sk_...</span> (Your ProRouter Key)</div>
                <div>Model ID: <span className="text-accent font-bold">{curlModel.canonicalModelId || curlModel.slug}</span></div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-fg">Claude Code CLI:</div>
              <div className="rounded-xl border border-line bg-panel2/90 p-2.5 font-mono text-[11px] text-mut space-y-1">
                <div>export ANTHROPIC_BASE_URL="<span className="text-fg">https://www.prorouter.in/v1</span>"</div>
                <div>export ANTHROPIC_API_KEY="<span className="text-fg">pro_sk_...</span>"</div>
                <div>claude --model <span className="text-accent font-bold">{curlModel.canonicalModelId || curlModel.slug}</span></div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-fg">curl:</div>
              <div className="relative rounded-xl border border-line bg-panel2/90 p-3 font-mono text-xs text-fg overflow-x-auto">
                <pre className="text-[11.5px] leading-relaxed">
                  {getCurlSnippet(curlModel.canonicalModelId || curlModel.slug)}
                </pre>
                <button
                  onClick={() => {
                    copyToClipboard(getCurlSnippet(curlModel.canonicalModelId || curlModel.slug), "modal-curl");
                    setCurlCopied(true);
                    setTimeout(() => setCurlCopied(false), 2000);
                  }}
                  className="absolute top-2.5 right-2.5 rounded-lg border border-line bg-panel px-2.5 py-1 text-xs text-mut hover:text-fg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {curlCopied ? <Check className="size-3 text-good" /> : <Copy className="size-3" />}
                  <span>{curlCopied ? "Copied" : "Copy curl"}</span>
                </button>
              </div>
            </div>

            <div className="flex justify-between items-center pt-2">
              <Link
                href={`/chat?model=${curlModel.slug}`}
                className="text-xs text-accent hover:underline flex items-center gap-1"
              >
                <span>Open in Playground</span>
                <ArrowRight className="size-3" />
              </Link>
              <Button size="sm" onClick={() => setCurlModel(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
