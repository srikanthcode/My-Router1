"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Copy,
  GitCompare,
  LockOpen,
  Search,
  SlidersHorizontal,
  Terminal,
  X,
} from "lucide-react";
import type { ModelSummary, ProviderSummary } from "@/lib/server-api";
import {
  compactNumber,
  isImageGenModel,
  isUncensoredModel,
  isUnlimitedPassEligibleModel,
  isVideoGenModel,
  matchesModelCapability,
  matchesModelCategory,
} from "@/lib/server-api";
import { getDeveloperBrand } from "@/lib/developer-brand";
import { useUnlimitedPassStatus } from "@/components/ModelPassAction";
import { DEFAULT_USD_TO_INR_RATE } from "@/lib/pricing-engine";
import { cx } from "@/lib/api";
import { Button, Modal } from "@/components/ui";

interface ModelsTableProps {
  initialModels: ModelSummary[];
  initialProviders?: ProviderSummary[];
  initialCurrency?: "INR" | "USD";
  initialCategory?: string;
  initialDeveloper?: string;
  initialQuery?: string;
  usdToInrRate?: number;
  freeEligibleSlugs?: string[];
}

const CATEGORY_TABS = [
  { key: "", label: "All Models" },
  { key: "uncensored", label: "Uncensored" },
  { key: "coding", label: "Coding & Agentic" },
  { key: "text", label: "Text & Chat" },
  { key: "reasoning", label: "Reasoning" },
  { key: "fast", label: "Fast" },
  { key: "vision", label: "Vision" },
  { key: "image", label: "Image Models" },
  { key: "video", label: "Video Models" },
  { key: "long_context", label: "Long Context" },
];

function getCapabilityTags(m: ModelSummary): string[] {
  const tags: string[] = [];
  if (isUncensoredModel(m)) tags.push("Uncensored");
  if (isVideoGenModel(m)) tags.push("Video");
  else if (isImageGenModel(m)) tags.push("Image");
  if (m.capabilities?.reasoning) tags.push("Reasoning");
  if (m.category === "coding" || m.slug.includes("code") || m.slug.includes("coder")) tags.push("Coding");
  if (m.capabilities?.toolCalls) tags.push("Tools");
  if (m.capabilities?.vision) tags.push("Vision");
  if (tags.length === 0 && m.capabilities?.streaming) tags.push("Streaming");
  if (tags.length === 0) tags.push("General");
  return tags.slice(0, 4);
}

const PROMO_7DAY_UNLIMITED_SLUGS = new Set([
  "inferdex-deepseek-v4.1-flash-1214-batch-free",
  "inferdex-deepseek-v4.1-flash-1214-flex-free",
  "inferdex-muse-ember-1.1-free",
  "inferdex-muse-ember-1.1",
]);
const PROMO_7DAY_UNLIMITED_END_MS = Date.parse("2027-01-06T11:53:00.000Z");

function is7DayUnlimitedModel(slug: string): boolean {
  return Date.now() <= PROMO_7DAY_UNLIMITED_END_MS && PROMO_7DAY_UNLIMITED_SLUGS.has(slug.toLowerCase());
}

export function ModelsTable({
  initialModels,
  initialCurrency = "INR",
  initialCategory = "",
  initialDeveloper = "",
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
  const passEligibleCount = useMemo(
    () => initialModels.filter((m) => isUnlimitedPassEligibleModel(m.slug)).length,
    [initialModels],
  );
  const [currency, setCurrency] = useState<"INR" | "USD">(initialCurrency);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [tierFilter, setTierFilter] = useState<"all" | "promo_free" | "pass_100" | "paid">("all");
  const [selectedDeveloper, setSelectedDeveloper] = useState<string>(initialDeveloper);
  const [selectedCapability, setSelectedCapability] = useState<string>("");
  const [sortBy, setSortBy] = useState<"rank" | "score" | "lowest_input" | "lowest_output" | "highest_context" | "alphabetical">("rank");
  const [pageSize, setPageSize] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [curlModel, setCurlModel] = useState<ModelSummary | null>(null);
  const [curlCopied, setCurlCopied] = useState(false);
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);
  const passStatus = useUnlimitedPassStatus();

  const toggleCompare = (slug: string) => {
    setCompareSlugs((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= 4) return [...prev.slice(1), slug];
      return [...prev, slug];
    });
  };

  const uniqueDevelopers = useMemo(() => {
    const set = new Set<string>();
    for (const m of initialModels) {
      set.add(getDeveloperBrand(m).label);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [initialModels]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { "": initialModels.length };
    for (const tab of CATEGORY_TABS) {
      if (!tab.key) continue;
      counts[tab.key] = initialModels.filter((m) => matchesModelCategory(m, tab.key)).length;
    }
    return counts;
  }, [initialModels]);

  const filteredModels = useMemo(() => {
    return initialModels
      .filter((m) => {
        const dev = getDeveloperBrand(m).label;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchesName = m.name.toLowerCase().includes(q);
          const matchesSlug = m.slug.toLowerCase().includes(q);
          const matchesDesc = m.description.toLowerCase().includes(q);
          const matchesDev = dev.toLowerCase().includes(q);
          const matchesCanonical = m.canonicalModelId?.toLowerCase().includes(q);
          if (!matchesName && !matchesSlug && !matchesDesc && !matchesDev && !matchesCanonical) {
            return false;
          }
        }
        if (selectedCategory && !matchesModelCategory(m, selectedCategory)) return false;
        if (selectedDeveloper && dev !== selectedDeveloper) return false;
        if (selectedCapability && !matchesModelCapability(m, selectedCapability)) return false;
        const isDailyFree = freeSet.has(m.slug);
        const is7DayUnlimited = is7DayUnlimitedModel(m.slug);
        const isPassEligible = isUnlimitedPassEligibleModel(m.slug);
        if (tierFilter === "promo_free" && !isDailyFree && !is7DayUnlimited) return false;
        if (tierFilter === "pass_100" && !isPassEligible) return false;
        if (tierFilter === "paid" && (isDailyFree || is7DayUnlimited)) return false;
        return true;
      })
      .sort((a, b) => {
        const is7DayA = is7DayUnlimitedModel(a.slug);
        const is7DayB = is7DayUnlimitedModel(b.slug);
        const isLaunchA = a.slug === "deepseek-v4.1-flash-1214-free";
        const isLaunchB = b.slug === "deepseek-v4.1-flash-1214-free";
        const isPromoA = freeSet.has(a.slug);
        const isPromoB = freeSet.has(b.slug);

        if (sortBy === "rank") {
          if (is7DayA && !is7DayB) return -1;
          if (!is7DayA && is7DayB) return 1;
          if (isLaunchA && !isLaunchB) return -1;
          if (!isLaunchA && isLaunchB) return 1;
          if (isPromoA && !isPromoB) return -1;
          if (!isPromoA && isPromoB) return 1;
          return a.rank - b.rank;
        }
        if (sortBy === "score") {
          return (b.benchmarks?.[0]?.score ?? b.rating ?? 0) - (a.benchmarks?.[0]?.score ?? a.rating ?? 0);
        }
        if (sortBy === "lowest_input") {
          const inA = a.customerPricingUsd?.inputPerMillion ?? a.pricing.inputPerMillion / paisePerUsd;
          const inB = b.customerPricingUsd?.inputPerMillion ?? b.pricing.inputPerMillion / paisePerUsd;
          return inA - inB;
        }
        if (sortBy === "lowest_output") {
          const outA = a.customerPricingUsd?.outputPerMillion ?? a.pricing.outputPerMillion / paisePerUsd;
          const outB = b.customerPricingUsd?.outputPerMillion ?? b.pricing.outputPerMillion / paisePerUsd;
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
  }, [initialModels, searchQuery, selectedCategory, selectedDeveloper, selectedCapability, tierFilter, sortBy, paisePerUsd, freeSet]);

  const totalItems = filteredModels.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const paginatedModels = useMemo(() => {
    if (pageSize >= 500) return filteredModels;
    const start = (currentPage - 1) * pageSize;
    return filteredModels.slice(start, start + pageSize);
  }, [filteredModels, currentPage, pageSize]);

  const copyToClipboard = (text: string, id: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const getCurlSnippet = (modelId: string) => `curl https://www.prorouter.in/v1/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $PROROUTER_API_KEY" \\
  -d '{
    "model": "${modelId}",
    "messages": [
      {"role": "user", "content": "Hello ProRouter!"}
    ]
  }'`;

  return (
    <div className="space-y-5">
      {/* ── 7-Day Unlimited Free Models Banner ── */}
      {Date.now() <= PROMO_7DAY_UNLIMITED_END_MS && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-good/35 bg-good/8 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-fg">
            <span className="inline-flex size-6 items-center justify-center rounded-md border border-good/40 bg-good/15 text-good">
              <Check className="size-3.5" />
            </span>
            <span>
              <strong className="font-semibold text-good">7 Days Unlimited Usage (Free)</strong> —{" "}
              <code className="font-mono text-[11px]">deepseek-v4.1-flash-1214-batch:free</code>,{" "}
              <code className="font-mono text-[11px]">deepseek-v4.1-flash-1214-flex:free</code>,{" "}
              <code className="font-mono text-[11px]">muse-ember-1.1:free</code>, and{" "}
              <code className="font-mono text-[11px]">muse-ember-1.1</code> are unlimited for 7 days (until Jan 6, 2027).
            </span>
          </div>
          <Link href="/free-ai-models" className="font-mono text-[11px] font-semibold text-good hover:underline">
            View 7-day models →
          </Link>
        </div>
      )}

      {/* ── 5-Day All-Models Unlimited Pass Status Strip ── */}
      {passStatus.hasAllModelsPass ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-good/35 bg-good/8 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-fg">
            <span className="inline-flex size-6 items-center justify-center rounded-md border border-good/40 bg-good/15 text-good">
              <Check className="size-3.5" />
            </span>
            <span>
              <strong className="font-semibold text-good">5-Day Unlimited Pass Active</strong> — All{" "}
              <strong className="font-mono tabular-nums">{passEligibleCount}</strong> tagged models are unlocked for unlimited Playground &amp; API usage.
            </span>
          </div>
          <Link href="/dashboard/subscriptions" className="font-mono text-[11px] font-semibold text-good hover:underline">
            Manage pass →
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-accent/30 bg-panel px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-mut">
            <span className="inline-flex size-6 items-center justify-center rounded-md border border-accent/35 bg-accent/12 text-accent">
              <LockOpen className="size-3.5" />
            </span>
            <span>
              <strong className="font-semibold text-fg">5-Day Limited Offer: ₹100</strong> unlocks the{" "}
              <strong className="font-mono tabular-nums text-fg">{passEligibleCount}</strong> tagged curated &amp; Sybil models unlimited — look for the{" "}
              <strong className="text-accent">Buy Unlimited · ₹100</strong> tag on eligible models.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTierFilter("pass_100");
                setCurrentPage(1);
              }}
              className="inline-flex h-7 items-center rounded-md border border-line2 bg-ink2 px-2.5 text-[11.5px] font-medium text-fg hover:border-accent/50 transition-colors cursor-pointer"
            >
              Show {passEligibleCount} Pass Models
            </button>
            <Link
              href={passStatus.checkoutHref}
              className="inline-flex h-7 items-center gap-1.5 rounded-md bg-accent px-3 text-[11.5px] font-semibold text-accent-ink hover:bg-accent2 transition-colors"
            >
              <LockOpen className="size-3" />
              <span>Unlock {passEligibleCount} · ₹100</span>
            </Link>
          </div>
        </div>
      )}

      {/* ── Search & Filters Toolbar ── */}
      <div className="rounded-xl border border-line bg-panel p-4 space-y-3.5">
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
              placeholder="Search models by name, ID, developer, or capability…"
              className="w-full rounded-lg border border-line bg-ink2 pl-10 pr-14 py-2 text-sm text-fg placeholder:text-mut2 focus:outline-hidden focus:border-accent font-mono"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-mut hover:text-fg font-mono cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Currency Switcher */}
            <div className="inline-flex rounded-lg border border-line bg-ink2 p-0.5">
              <button
                type="button"
                onClick={() => setCurrency("INR")}
                className={cx(
                  "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                  currency === "INR" ? "bg-accent text-accent-ink" : "text-mut hover:text-fg"
                )}
              >
                INR (₹)
              </button>
              <button
                type="button"
                onClick={() => setCurrency("USD")}
                className={cx(
                  "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                  currency === "USD" ? "bg-accent text-accent-ink" : "text-mut hover:text-fg"
                )}
              >
                USD ($)
              </button>
            </div>

            {/* Developer Filter */}
            <select
              value={selectedDeveloper}
              onChange={(e) => {
                setSelectedDeveloper(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg border border-line bg-ink2 px-2.5 py-1.5 text-xs text-fg focus:outline-hidden cursor-pointer"
            >
              <option value="" className="bg-panel text-fg">All Developers</option>
              {uniqueDevelopers.map((d) => (
                <option key={d} value={d} className="bg-panel text-fg">{d}</option>
              ))}
            </select>

            {/* Sort Selector */}
            <div className="flex items-center gap-1.5 rounded-lg border border-line bg-ink2 px-2.5 py-1.5">
              <SlidersHorizontal className="size-3.5 text-mut2" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-transparent text-xs font-medium text-fg focus:outline-hidden cursor-pointer"
              >
                <option value="rank" className="bg-panel text-fg">Default Rank</option>
                <option value="highest_context" className="bg-panel text-fg">Highest Context</option>
                <option value="lowest_input" className="bg-panel text-fg">Lowest Input Price</option>
                <option value="lowest_output" className="bg-panel text-fg">Lowest Output Price</option>
                <option value="score" className="bg-panel text-fg">Intelligence Score</option>
                <option value="alphabetical" className="bg-panel text-fg">Alphabetical</option>
              </select>
            </div>
          </div>
        </div>

        {/* Tier, Capability, Category & Count */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-line bg-ink2 p-0.5">
              <button
                type="button"
                onClick={() => { setTierFilter("all"); setCurrentPage(1); }}
                className={cx(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                  tierFilter === "all" ? "bg-accent text-accent-ink font-semibold" : "text-mut hover:text-fg"
                )}
              >
                All ({initialModels.length})
              </button>
              <button
                type="button"
                onClick={() => { setTierFilter("promo_free"); setCurrentPage(1); }}
                className={cx(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                  tierFilter === "promo_free" ? "bg-accent text-accent-ink font-semibold" : "text-accent hover:bg-accent/10"
                )}
              >
                Free Tier ({dailyFreeCount})
              </button>
              <button
                type="button"
                onClick={() => { setTierFilter("pass_100"); setCurrentPage(1); }}
                className={cx(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                  tierFilter === "pass_100" ? "bg-accent text-accent-ink font-semibold" : "text-accent hover:bg-accent/10"
                )}
              >
                ₹100 Pass ({passEligibleCount})
              </button>
              <button
                type="button"
                onClick={() => { setTierFilter("paid"); setCurrentPage(1); }}
                className={cx(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                  tierFilter === "paid" ? "bg-accent text-accent-ink font-semibold" : "text-mut hover:text-fg"
                )}
              >
                Paid ({Math.max(initialModels.length - dailyFreeCount, 0)})
              </button>
            </div>

            <select
              value={selectedCapability}
              onChange={(e) => {
                setSelectedCapability(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg border border-line bg-ink2 px-2.5 py-1 text-xs text-fg focus:outline-hidden cursor-pointer"
            >
              <option value="" className="bg-panel text-fg">All Capabilities</option>
              <option value="uncensored" className="bg-panel text-fg">Uncensored / Abliterated</option>
              <option value="imageGeneration" className="bg-panel text-fg">Image Generation</option>
              <option value="videoGeneration" className="bg-panel text-fg">Video Generation</option>
              <option value="reasoning" className="bg-panel text-fg">Reasoning</option>
              <option value="toolCalls" className="bg-panel text-fg">Tools / Function Calling</option>
              <option value="vision" className="bg-panel text-fg">Vision</option>
              <option value="streaming" className="bg-panel text-fg">Streaming</option>
            </select>
          </div>

          <div className="flex items-center gap-3 text-xs text-mut">
            <span>
              <strong className="font-mono text-fg">{filteredModels.length}</strong> models available
            </span>
            <div className="flex items-center gap-1 rounded-lg border border-line bg-ink2 px-2 py-0.5">
              <span className="text-[11px] text-mut2">Show:</span>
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
                <option value={600} className="bg-panel text-fg">All</option>
              </select>
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {CATEGORY_TABS.map((cat) => {
            const isActive = selectedCategory === cat.key;
            const count = categoryCounts[cat.key] ?? 0;
            return (
              <button
                key={cat.key || "all"}
                type="button"
                onClick={() => { setSelectedCategory(cat.key); setCurrentPage(1); }}
                className={cx(
                  "whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors shrink-0 cursor-pointer inline-flex items-center gap-1.5",
                  isActive
                    ? "bg-accent text-accent-ink font-semibold"
                    : "border border-line bg-ink2 text-mut hover:text-fg"
                )}
              >
                <span>{cat.label}</span>
                <span className={cx("font-mono text-[10px] tabular-nums", isActive ? "opacity-85" : "text-mut2")}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Compare bar */}
      {compareSlugs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <GitCompare className="size-4 text-accent shrink-0" />
            <span className="font-medium text-fg">Compare ({compareSlugs.length}/4):</span>
            {compareSlugs.map((slug) => (
              <span
                key={slug}
                className="inline-flex items-center gap-1 rounded border border-line bg-panel px-2 py-0.5 font-mono text-[11px] text-fg"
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
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink hover:bg-accent2 transition-colors"
            >
              <span>Compare selected</span>
              <ArrowRight className="size-3" />
            </Link>
          </div>
        </div>
      )}

      {/* ── Mobile Card List (< md) ── */}
      <div className="md:hidden space-y-3">
        {paginatedModels.length === 0 ? (
          <div className="rounded-xl border border-line bg-panel p-6 text-center text-xs text-mut">
            No models found matching your filters.
          </div>
        ) : (
          paginatedModels.map((m) => {
            const dev = getDeveloperBrand(m);
            const capTags = getCapabilityTags(m);
            const isLaunchOffer = m.slug === "deepseek-v4.1-flash-1214-free";
            const is7DayUnlimited = is7DayUnlimitedModel(m.slug);
            const isDailyFree = !isLaunchOffer && !is7DayUnlimited && freeSet.has(m.slug);
            const isPassEligible = isUnlimitedPassEligibleModel(m.slug);
            const isRowUnlocked =
              (isPassEligible && passStatus.hasAllModelsPass) ||
              (isLaunchOffer && passStatus.hasDeepSeekLaunchPass);
            const canonicalId = m.canonicalModelId || m.slug;
            const inputUsd = m.customerPricingUsd?.inputPerMillion ?? m.pricing.inputPerMillion / paisePerUsd;
            const outputUsd = m.customerPricingUsd?.outputPerMillion ?? m.pricing.outputPerMillion / paisePerUsd;
            const inStr = currency === "INR" ? `₹${(m.pricing.inputPerMillion / 100).toFixed(2)}` : `$${inputUsd.toFixed(2)}`;
            const outStr = currency === "INR" ? `₹${(m.pricing.outputPerMillion / 100).toFixed(2)}` : `$${outputUsd.toFixed(2)}`;
            const isCompared = compareSlugs.includes(m.slug);

            return (
              <div
                key={`mob-${m.slug}`}
                className={cx(
                  "rounded-lg border-2 border-line2/75 bg-panel p-3 space-y-2",
                  (isLaunchOffer || isDailyFree) && "border-l-2 border-l-accent"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      className={cx(
                        "mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded border font-mono text-[10px] font-semibold",
                        dev.badgeClass
                      )}
                      aria-hidden="true"
                    >
                      {dev.short}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link href={`/models/${m.slug}`} className="font-semibold text-[13px] text-fg hover:text-accent">
                          {m.name}
                        </Link>
                        {isRowUnlocked ? (
                          <span
                            title={`${m.name} unlocked — Unlimited 5-day usage active`}
                            className="inline-flex items-center gap-1 rounded border border-good/40 bg-good/12 px-1.5 py-0.5 font-mono text-[9.5px] leading-none font-semibold text-good"
                          >
                            <Check className="size-2.5" />
                            <span>Unlocked · Unlimited</span>
                          </span>
                        ) : isPassEligible ? (
                          <Link
                            href={passStatus.checkoutHref}
                            title={`Pay ₹100 to unlock ${m.name} + ${passEligibleCount} curated & Sybil models unlimited for 5 days`}
                            className="inline-flex items-center gap-1 rounded border border-accent/40 bg-accent/12 px-1.5 py-0.5 font-mono text-[9.5px] leading-none font-semibold text-accent hover:bg-accent hover:text-accent-ink transition-colors"
                          >
                            <LockOpen className="size-2.5" />
                            <span>₹100 Unlimited</span>
                          </Link>
                        ) : null}
                        {is7DayUnlimited ? (
                          <span className="rounded border border-good/40 bg-good/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-good">
                            7 Days Unlimited · Free
                          </span>
                        ) : isLaunchOffer ? (
                          <span className="rounded border border-accent/35 bg-accent/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent">
                            ₹1 Launch
                          </span>
                        ) : isDailyFree && (
                          <span className="rounded border border-good/30 bg-good/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-good">
                            Free
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-mut2">
                        <span>{dev.label}</span>
                        <span>·</span>
                        <span className="truncate">{canonicalId}</span>
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded border border-good/30 bg-good/10 px-2 py-0.5 font-mono text-[10.5px] font-medium text-good">
                    <span className="size-1.5 rounded-full bg-good" />
                    Live
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-line pt-2.5 text-xs">
                  <div>
                    <div className="text-[11px] text-mut2">Input / Output (1M)</div>
                    <div className="font-mono font-semibold text-fg tabular-nums">
                      {isRowUnlocked
                        ? <span className="text-good">Unlimited · Unlocked</span>
                        : isLaunchOffer
                          ? "₹1 / mo · Unlimited"
                          : isDailyFree
                            ? "Free · 1M/day"
                            : `${inStr} · ${outStr}`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-mut2">Context</div>
                    <div className="font-mono font-semibold text-fg tabular-nums">{compactNumber(m.contextWindow)}</div>
                  </div>
                </div>

                <div className="text-[11.5px] font-mono text-mut">
                  {capTags.join(" · ")}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                  <div className="flex items-center gap-2">
                    {isLaunchOffer && !isRowUnlocked && (
                      <Link
                        href="/dashboard/subscriptions?plan=deepseek-launch-1"
                        className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-ink hover:bg-accent2"
                      >
                        Pay ₹1
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleCompare(m.slug)}
                      className={cx(
                        "rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer",
                        isCompared ? "border-accent bg-accent/15 text-accent" : "border-line bg-ink2 text-mut"
                      )}
                    >
                      {isCompared ? "Added" : "Compare"}
                    </button>
                  </div>
                  <Link href={`/chat?model=${m.slug}`} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:text-accent2">
                    <span>Chat</span>
                    <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ── Scannable Desktop Model Directory Table (>= md) ── */}
      <div className="hidden md:block rounded-xl border border-line2 bg-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-line2 bg-ink2 text-[10.5px] font-mono uppercase tracking-wider text-mut2">
                <th scope="col" className="py-2.5 pl-3 pr-2 w-10 text-center">#</th>
                <th scope="col" className="py-2.5 px-2.5 min-w-[300px]">Model</th>
                <th scope="col" className="py-2.5 px-2.5 w-[84px]">Status</th>
                <th scope="col" className="py-2.5 px-2.5 w-[104px]">Developer</th>
                <th scope="col" className="py-2.5 px-2.5 w-[76px] text-right">Context</th>
                <th scope="col" className="py-2.5 px-2.5 min-w-[148px] text-right">
                  {currency === "INR" ? "In / Out (₹ / 1M)" : "In / Out ($ / 1M)"}
                </th>
                <th scope="col" className="py-2.5 px-3 min-w-[190px]">Capabilities</th>
                <th scope="col" className="py-2.5 pl-2.5 pr-3 w-[144px] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-line2/70 text-[12.5px]">
              {paginatedModels.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-14 text-center text-mut">
                    <p className="text-sm font-medium text-fg">No models found matching your filters.</p>
                    <p className="text-xs text-mut2 mt-1">Try clearing your search or selecting another developer or category.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedCategory("");
                        setTierFilter("all");
                        setSelectedDeveloper("");
                        setSelectedCapability("");
                      }}
                      className="mt-3 inline-flex items-center gap-1.5 text-xs text-accent hover:underline font-medium cursor-pointer"
                    >
                      Reset all filters
                    </button>
                  </td>
                </tr>
              ) : (
                paginatedModels.map((m, idx) => {
                  const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                  const dev = getDeveloperBrand(m);
                  const capTags = getCapabilityTags(m);
                  const isLaunchOffer = m.slug === "deepseek-v4.1-flash-1214-free";
                  const is7DayUnlimited = is7DayUnlimitedModel(m.slug);
                  const isDailyFree = !isLaunchOffer && !is7DayUnlimited && freeSet.has(m.slug);
                  const isPassEligible = isUnlimitedPassEligibleModel(m.slug);
                  const isRowUnlocked =
                    (isPassEligible && passStatus.hasAllModelsPass) ||
                    (isLaunchOffer && passStatus.hasDeepSeekLaunchPass);
                  const canonicalId = m.canonicalModelId || m.slug;
                  const isCompared = compareSlugs.includes(m.slug);

                  const inputUsd = m.customerPricingUsd?.inputPerMillion ?? m.pricing.inputPerMillion / paisePerUsd;
                  const outputUsd = m.customerPricingUsd?.outputPerMillion ?? m.pricing.outputPerMillion / paisePerUsd;
                  const formattedIn = currency === "INR" ? `₹${(m.pricing.inputPerMillion / 100).toFixed(2)}` : `$${inputUsd.toFixed(2)}`;
                  const formattedOut = currency === "INR" ? `₹${(m.pricing.outputPerMillion / 100).toFixed(2)}` : `$${outputUsd.toFixed(2)}`;

                  return (
                    <tr
                      key={m.slug}
                      className={cx(
                        "group transition-colors duration-150 odd:bg-panel even:bg-ink2/55 hover:bg-panel2",
                        (isLaunchOffer || isDailyFree) && "border-l-2 border-l-accent bg-accent/[0.035]!"
                      )}
                    >
                      {/* 1. Row Index */}
                      <td className="py-2 pl-3 pr-2 text-center font-mono text-[11px] tabular-nums text-mut2">
                        {globalIdx}
                      </td>

                      {/* 2. Developer Icon + Distinct Model Name + Canonical Slug */}
                      <td className="py-2 px-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={cx(
                              "inline-flex size-6.5 shrink-0 items-center justify-center rounded border font-mono text-[10px] font-semibold",
                              dev.badgeClass
                            )}
                            aria-hidden="true"
                          >
                            {dev.short}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Link
                                href={`/models/${m.slug}`}
                                className="font-semibold text-[13px] leading-snug text-fg hover:text-accent transition-colors truncate"
                              >
                                {m.name}
                              </Link>
                              {isRowUnlocked ? (
                                <span
                                  title={`${m.name} unlocked — Unlimited 5-day usage active`}
                                  className="inline-flex shrink-0 items-center gap-1 rounded border border-good/40 bg-good/12 px-1.5 py-0.5 font-mono text-[9.5px] leading-none font-semibold text-good whitespace-nowrap"
                                >
                                  <Check className="size-2.5" />
                                  <span>Unlocked · Unlimited</span>
                                </span>
                              ) : isPassEligible ? (
                                <Link
                                  href={passStatus.checkoutHref}
                                  title={`Pay ₹100 to unlock ${m.name} + ${passEligibleCount} curated & Sybil models unlimited for 5 days`}
                                  className="inline-flex shrink-0 items-center gap-1 rounded border border-accent/40 bg-accent/12 px-1.5 py-0.5 font-mono text-[9.5px] leading-none font-semibold text-accent hover:bg-accent hover:text-accent-ink transition-colors whitespace-nowrap"
                                >
                                  <LockOpen className="size-2.5" />
                                  <span>₹100 Unlimited</span>
                                </Link>
                              ) : null}
                              {is7DayUnlimited && (
                                <span className="inline-flex shrink-0 items-center rounded border border-good/40 bg-good/15 px-1.5 py-0.5 font-mono text-[9.5px] leading-none font-semibold text-good whitespace-nowrap">
                                  7 Days Unlimited · Free
                                </span>
                              )}
                              {isLaunchOffer && (
                                <span className="inline-flex shrink-0 items-center rounded border border-accent/35 bg-accent/12 px-1.5 py-0.5 font-mono text-[9.5px] leading-none font-semibold text-accent">
                                  Launch
                                </span>
                              )}
                              {isDailyFree && (
                                <span className="inline-flex shrink-0 items-center rounded border border-good/30 bg-good/10 px-1.5 py-0.5 font-mono text-[9.5px] leading-none font-semibold text-good">
                                  Free
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => copyToClipboard(canonicalId, `copy-${m.slug}`)}
                                title="Copy canonical model ID"
                                className="group/copy inline-flex items-center gap-1 font-mono text-[10.5px] leading-tight text-mut2 hover:text-fg transition-colors cursor-pointer truncate max-w-[260px]"
                              >
                                <span className="truncate">{canonicalId}</span>
                                {copiedId === `copy-${m.slug}` ? (
                                  <Check className="size-2.5 shrink-0 text-good" />
                                ) : (
                                  <Copy className="size-2.5 shrink-0 opacity-40 group-hover/copy:opacity-100 transition-opacity" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 3. Status Pill */}
                      <td className="py-2 px-2.5">
                        <span className="inline-flex items-center gap-1 rounded border border-good/30 bg-good/10 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-good">
                          <span className="size-1.5 rounded-full bg-good" aria-hidden="true" />
                          Live
                        </span>
                      </td>

                      {/* 4. Developer / Publisher */}
                      <td className="py-2 px-2.5 text-[12px] font-medium text-mut">
                        {dev.label}
                      </td>

                      {/* 5. Context Window */}
                      <td className="py-2 px-2.5 text-right font-mono text-[12px] font-semibold tabular-nums text-fg">
                        {compactNumber(m.contextWindow)}
                      </td>

                      {/* 6. Clean Input / Output Pricing */}
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                        {isRowUnlocked ? (
                          <div className="inline-flex items-center gap-1">
                            <span className="text-[12px] font-semibold text-good">Unlimited</span>
                            <span className="text-[10.5px] text-good/80">· Active</span>
                          </div>
                        ) : isLaunchOffer ? (
                          <div className="inline-flex items-center gap-1">
                            <span className="text-[12px] font-semibold text-accent">₹1 / mo</span>
                            <span className="text-[10.5px] text-good">· Unlimited</span>
                          </div>
                        ) : isDailyFree ? (
                          <div className="inline-flex items-center gap-1">
                            <span className="text-[12px] font-semibold text-good">Free</span>
                            <span className="text-[10.5px] text-mut2">· 1M/day</span>
                          </div>
                        ) : (
                          <span className="text-[12px] font-medium text-fg">
                            {formattedIn} <span className="text-mut2">/</span> {formattedOut}
                          </span>
                        )}
                      </td>

                      {/* 7. Crisp Scannable Capabilities */}
                      <td className="py-2 px-3 font-mono text-[11px] text-mut">
                        {capTags.join(" · ")}
                      </td>

                      {/* 8. Clear Actions */}
                      <td className="py-2 pl-2.5 pr-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {isLaunchOffer && !isRowUnlocked && (
                            <Link
                              href="/dashboard/subscriptions?plan=deepseek-launch-1"
                              className="inline-flex h-6.5 items-center rounded bg-accent px-2 text-[10.5px] font-semibold text-accent-ink hover:bg-accent2 transition-colors whitespace-nowrap"
                            >
                              Pay ₹1
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleCompare(m.slug)}
                            title={isCompared ? "Remove from comparison" : "Add to comparison"}
                            className={cx(
                              "inline-flex size-6.5 items-center justify-center rounded border transition-colors cursor-pointer",
                              isCompared
                                ? "border-accent bg-accent/15 text-accent"
                                : "border-line bg-ink2 text-mut hover:text-fg hover:border-line2"
                            )}
                          >
                            <GitCompare className="size-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCurlModel(m);
                              setCurlCopied(false);
                            }}
                            title="View API curl snippet"
                            className="inline-flex size-6.5 items-center justify-center rounded border border-line bg-ink2 text-mut hover:text-fg hover:border-line2 transition-colors cursor-pointer"
                          >
                            <Terminal className="size-3" />
                          </button>
                          <Link
                            href={`/chat?model=${m.slug}`}
                            className="inline-flex h-6.5 items-center gap-1 rounded border border-line bg-ink2 px-2 text-[11.5px] font-semibold text-accent hover:border-accent/50 hover:bg-accent hover:text-accent-ink transition-colors whitespace-nowrap"
                          >
                            <span>Chat</span>
                            <ArrowRight className="size-3" />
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

        {/* ── Pagination Controls ── */}
        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-line bg-ink2 text-xs text-mut">
            <div>
              Showing <strong className="text-fg font-mono">{(currentPage - 1) * pageSize + 1}</strong> to{" "}
              <strong className="text-fg font-mono">{Math.min(currentPage * pageSize, totalItems)}</strong> of{" "}
              <strong className="text-fg font-mono">{totalItems}</strong> models
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="rounded-md border border-line bg-panel px-3 py-1 font-medium text-fg disabled:opacity-40 disabled:pointer-events-none hover:bg-panel2 transition-colors cursor-pointer"
              >
                Previous
              </button>
              <span className="px-2 font-mono text-xs text-mut2">
                Page <strong className="text-fg">{currentPage}</strong> of <strong>{totalPages}</strong>
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="rounded-md border border-line bg-panel px-3 py-1 font-medium text-fg disabled:opacity-40 disabled:pointer-events-none hover:bg-panel2 transition-colors cursor-pointer"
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
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11.5px] text-mut">
                Works with <strong className="text-fg">Cline, Kilo Code, Claude Code, Cursor &amp; OpenAI SDK</strong>.
              </p>
              <code className="rounded bg-panel2 px-2 py-0.5 font-mono text-[11px] text-accent border border-line">
                {curlModel.canonicalModelId || curlModel.slug}
              </code>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-fg">OpenAI SDK / Cline / Roo Code</div>
              <div className="rounded-lg border border-line bg-panel2/90 p-2 font-mono text-[11px] text-mut space-y-0.5">
                <div>Base URL: <span className="text-fg font-semibold">https://www.prorouter.in/v1</span></div>
                <div>Model ID: <span className="text-accent font-semibold">{curlModel.canonicalModelId || curlModel.slug}</span></div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-fg">Claude Code CLI</div>
              <div className="rounded-lg border border-line bg-panel2/90 p-2 font-mono text-[11px] text-mut space-y-0.5 overflow-x-auto">
                <div>export ANTHROPIC_BASE_URL=&quot;<span className="text-fg">https://www.prorouter.in/v1</span>&quot;</div>
                <div>claude --model <span className="text-accent font-semibold">{curlModel.canonicalModelId || curlModel.slug}</span></div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-fg">curl</span>
                <button
                  type="button"
                  onClick={() => {
                    copyToClipboard(getCurlSnippet(curlModel.canonicalModelId || curlModel.slug), "modal-curl");
                    setCurlCopied(true);
                    setTimeout(() => setCurlCopied(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-line bg-ink2 px-2 py-0.5 text-[11px] text-mut hover:text-fg transition-colors cursor-pointer"
                >
                  {curlCopied ? <Check className="size-3 text-good" /> : <Copy className="size-3" />}
                  <span>{curlCopied ? "Copied" : "Copy curl"}</span>
                </button>
              </div>
              <div className="rounded-lg border border-line bg-panel2/90 p-2.5 font-mono text-fg overflow-x-auto">
                <pre className="text-[11px] leading-snug">
                  {getCurlSnippet(curlModel.canonicalModelId || curlModel.slug)}
                </pre>
              </div>
            </div>

            <div className="flex justify-between items-center border-t border-line pt-2.5">
              <Link
                href={`/chat?model=${curlModel.slug}`}
                className="text-xs font-medium text-accent hover:underline flex items-center gap-1"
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
