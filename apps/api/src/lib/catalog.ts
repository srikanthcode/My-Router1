import { desc, eq, gte, or, sql } from "drizzle-orm";
import { getDb, modelCapabilities, modelLimits, modelPricing, modelProviders, models, providers, providerHealth } from "@pro/database";
import type { ModelCapabilities, ModelDto, ModelPricing, ProviderDto } from "@pro/shared";
import { getUsdToInrRate, loadActivePricingTiers, resolveEffectivePricing, type EffectivePricing } from "./pricing.js";
import { ModelProfileRegistry, resolveProfilePricingInr } from "@pro/routing";

export interface ModelFilters {
  q?: string;
  provider?: string;
  free?: boolean;
  paid?: boolean;
  category?: "coding" | "reasoning" | "vision" | "image" | "audio" | "tools";
  minContext?: number;
  sort?: "rank" | "popularity" | "rating" | "newest" | "price_asc" | "price_desc" | "latency";
  limit?: number;
  offset?: number;
}

export async function listModels(filters: ModelFilters = {}): Promise<{ items: ModelDto[]; total: number }> {
  const db = await getDb();
  const conditions = [];
  conditions.push(sql`${models.status} IN ('active','coming_soon')`);
  if (filters.q) {
    const escaped = filters.q.toLowerCase().replace(/[\\%_]/g, "\\$&");
    const q = `%${escaped}%`;
    conditions.push(
      or(
        sql`lower(${models.name}) LIKE ${q} ESCAPE '\\'`,
        sql`lower(${models.slug}) LIKE ${q} ESCAPE '\\'`,
        sql`lower(${models.description}) LIKE ${q} ESCAPE '\\'`,
      )!,
    );
  }
  if (filters.provider) {
    const p = (await db.select().from(providers).where(eq(providers.slug, filters.provider)))[0];
    if (!p) return { items: [], total: 0 };
    conditions.push(eq(models.providerId, p.id));
  }
  if (filters.free) conditions.push(eq(models.isFree, true));
  if (filters.paid) conditions.push(eq(models.isFree, false));
  if (filters.minContext) conditions.push(gte(models.contextWindow, filters.minContext));

  const where = conditions.length ? sql.join(conditions, sql` AND `) : undefined;
  const totalRows = await db.select({ n: sql<number>`count(*)::int` }).from(models).where(where);
  const total = totalRows[0]?.n ?? 0;

  let orderBy: any = desc(models.popularity);
  switch (filters.sort) {
    case "rank": orderBy = models.rank; break;
    case "rating": orderBy = desc(models.rating); break;
    case "newest": orderBy = desc(models.createdAt); break;
    case "price_asc": orderBy = models.rank; break;
    case "price_desc": orderBy = desc(models.rank); break;
    case "latency": orderBy = models.rank; break;
    default: orderBy = desc(models.popularity);
  }

  const rows = await db
    .select({ model: models, pricing: modelPricing, caps: modelCapabilities, providerSlug: providers.slug, providerName: providers.name })
    .from(models)
    .leftJoin(modelPricing, eq(modelPricing.modelId, models.id))
    .leftJoin(modelCapabilities, eq(modelCapabilities.modelId, models.id))
    .leftJoin(providers, eq(providers.id, models.providerId))
    .where(where)
    .orderBy(orderBy)
    .limit(Math.min(filters.limit ?? 60, 3000))
    .offset(filters.offset ?? 0);

  const linkRows = await db.select().from(modelProviders);
  const providerRows = await db.select().from(providers);
  const linksByModel = new Map<string, typeof linkRows>();
  for (const l of linkRows) {
    const arr = linksByModel.get(l.modelId) ?? [];
    arr.push(l);
    linksByModel.set(l.modelId, arr);
  }
  const providerById = new Map(providerRows.map((p) => [p.id, p]));
  const [tiers, usdToInrRate] = await Promise.all([loadActivePricingTiers(), getUsdToInrRate()]);

  let items = rows.map((r) => {
    const effective = resolveEffectivePricing(r.model, r.pricing, r.model.pricingTier ? tiers.get(r.model.pricingTier) ?? null : null, usdToInrRate);
    return toModelDto(r.model, r.pricing, r.caps, r.providerSlug ?? "", r.providerName ?? "", linksByModel.get(r.model.id) ?? [], providerById, effective);
  });

  if (filters.category) {
    items = items.filter((m) => matchCategory(m, filters.category!));
  }
  if (filters.sort === "price_asc") items.sort((a, b) => a.pricing.inputPerMillion - b.pricing.inputPerMillion);
  if (filters.sort === "price_desc") items.sort((a, b) => b.pricing.inputPerMillion - a.pricing.inputPerMillion);
  if (filters.sort === "latency") items.sort((a, b) => (a.latencyMs ?? 9e9) - (b.latencyMs ?? 9e9));

  // Fall back to curated static profiles only if the database catalog is unseeded
  const dbCuratedRows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(models)
    .where(sql`${models.status} IN ('active','coming_soon')`);
  if ((dbCuratedRows[0]?.n ?? 0) === 0) {
    const existingSlugs = new Set(items.map((i) => i.slug.toLowerCase()));
    const allProfiles = ModelProfileRegistry.getAll();
    for (const p of allProfiles) {
      if (existingSlugs.has(p.id.toLowerCase())) continue;
      if (filters.free && !p.isFree) continue;
      if (filters.paid && p.isFree) continue;
      if (filters.minContext && p.contextWindow < filters.minContext) continue;
      if (filters.q) {
        const qL = filters.q.toLowerCase();
        if (!p.id.toLowerCase().includes(qL) && !p.name.toLowerCase().includes(qL) && !p.description.toLowerCase().includes(qL)) continue;
      }
      if (filters.category) {
        if (filters.category === "coding" && p.capabilities.coding !== "supported") continue;
        if (filters.category === "reasoning" && p.capabilities.reasoning !== "supported") continue;
        if (filters.category === "vision" && p.capabilities.vision !== "supported") continue;
        if (filters.category === "tools" && p.capabilities.tool_calling !== "supported") continue;
      }
      items.push({
        id: p.id,
        slug: p.id,
        name: p.name,
        description: p.description,
        providerName: "ProRouter Gateway",
        providerSlug: "prorouter-gateway",
        type: "chat",
        status: "active",
        isFree: p.isFree,
        pricing: resolveProfilePricingInr(p, usdToInrRate),
        capabilities: {
          modalities: p.capabilities.vision === "supported" ? ["text", "image"] : ["text"],
          streaming: p.capabilities.streaming === "supported",
          toolCalls: p.capabilities.tool_calling === "supported",
          structuredOutputs: p.capabilities.json_structured === "supported",
          reasoning: p.capabilities.reasoning === "supported",
          vision: p.capabilities.vision === "supported",
          imageGeneration: false,
          audio: false,
          jsonMode: true,
        },
        contextWindow: p.contextWindow,
        maxOutputTokens: p.maxOutputTokens,
        throughputTps: 85,
        uptimePercent: 99.9,
        rank: p.rank,
        popularity: p.popularity,
        rating: 98,
        latencyMs: 220,
        available: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      existingSlugs.add(p.id.toLowerCase());
    }
  }

  return { items, total: Math.max(total, items.length) };
}

function matchCategory(m: ModelDto, category: string): boolean {
  const cat = category.toLowerCase().trim();
  const slugName = `${m.name} ${m.slug}`.toLowerCase();
  const text = `${slugName} ${m.description}`.toLowerCase();
  const isVideo = /(^|[-_/\s])(veo|sora|kling|wan\d|wan-|luma|pika|vidu|hailuo|cogvideo|hunyuan-video|minimax-video|minimax-h3|seedance|runway|grok-imagine-video|video)([-_/\s]|$)/i.test(slugName);
  const isImage = m.capabilities.imageGeneration || (!isVideo && /(^|[-_/\s])(flux|imagen|sdxl|stable-diff|recraft|ideogram|seedream|nano-banana|hidream|cogview|glm-image|hunyuan-image|qwen-image|z-image|lucid-origin|phoenix-1|chroma|proteus|playground-v|image-01|riverflow|grok-imagine-image|gpt-image|dall-e|midjourney|bagel|image-edit|seededit|wai-illustrious|krea-)([-_/\s]|$)/i.test(slugName));
  switch (cat) {
    case "uncensored":
      return /(uncensor|abliterat|heretic|antislop|darkidol|dark-gemistry|chimerax|darksoul|shadowsiren|assguard|unshackled|dolphin|venice-edition|mythalion|fimbulvetr|euryale|rocinante|synthia|kimiko|fimi|novelist|fabled|unfiltered|glistening-gem)/i.test(text);
    case "image":
      return isImage;
    case "video":
      return isVideo;
    case "coding":
      return /(code|coder|codestral|devstral|swe|agentic|kimi-k|programming|coding)/i.test(text) || m.capabilities.toolCalls;
    case "reasoning":
      return m.capabilities.reasoning || /(reason|thinking|deepseek-r1|qwq|\bo1\b|\bo3\b|\bo4\b)/i.test(slugName);
    case "vision":
      return m.capabilities.vision || /(vision|\bvl\b|omni|multimodal)/i.test(slugName);
    case "fast":
      return /(flash|mini|nano|lite|haiku|turbo|instant|fast|ultraspeed|lightning)/i.test(slugName);
    case "long_context":
    case "long-context":
      return m.contextWindow >= 500_000;
    case "text":
      return !isImage && !isVideo;
    case "audio":
      return m.capabilities.audio;
    case "tools":
      return m.capabilities.toolCalls;
    default:
      return true;
  }
}

export async function getModelDetail(slug: string): Promise<{
  model: ModelDto;
  limits: { perMinute: number; perHour: number; perDay: number; concurrency: number; queuePriority: number } | null;
  routes: Array<{ providerSlug: string; providerName: string; priority: number; status: string; healthy: boolean }>;
} | null> {
  const db = await getDb();
  const rows = await db
    .select({ model: models, pricing: modelPricing, caps: modelCapabilities, providerSlug: providers.slug, providerName: providers.name })
    .from(models)
    .leftJoin(modelPricing, eq(modelPricing.modelId, models.id))
    .leftJoin(modelCapabilities, eq(modelCapabilities.modelId, models.id))
    .leftJoin(providers, eq(providers.id, models.providerId))
    .where(eq(models.slug, slug));
  const row = rows[0];
  if (!row) {
    const profile = ModelProfileRegistry.get(slug);
    if (!profile) return null;
    const usdToInrRate = await getUsdToInrRate();
    const dto: ModelDto = {
      id: profile.id,
      slug: profile.id,
      name: profile.name,
      description: profile.description,
      providerName: "ProRouter Gateway",
      providerSlug: "prorouter-gateway",
      type: "chat",
      status: "active",
      isFree: profile.isFree,
      pricing: resolveProfilePricingInr(profile, usdToInrRate),
      capabilities: {
        modalities: profile.capabilities.vision === "supported" ? ["text", "image"] : ["text"],
        streaming: profile.capabilities.streaming === "supported",
        toolCalls: profile.capabilities.tool_calling === "supported",
        structuredOutputs: profile.capabilities.json_structured === "supported",
        reasoning: profile.capabilities.reasoning === "supported",
        vision: profile.capabilities.vision === "supported",
        imageGeneration: false,
        audio: false,
        jsonMode: true,
      },
      contextWindow: profile.contextWindow,
      maxOutputTokens: profile.maxOutputTokens,
      throughputTps: 85,
      uptimePercent: 99.9,
      rank: profile.rank,
      popularity: profile.popularity,
      rating: 98,
      latencyMs: 220,
      available: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return {
      model: dto,
      limits: { perMinute: 30, perHour: 300, perDay: 3000, concurrency: 5, queuePriority: 1 },
      routes: [
        { providerSlug: "prorouter-gateway", providerName: "Primary Gateway", priority: 1, status: "active", healthy: true },
        { providerSlug: "requesty", providerName: "Secondary Gateway", priority: 2, status: "active", healthy: true },
      ],
    };
  }

  const links = await db
    .select({ link: modelProviders, provider: providers })
    .from(modelProviders)
    .innerJoin(providers, eq(providers.id, modelProviders.providerId))
    .where(eq(modelProviders.modelId, row.model.id));
  const linkRows = links.map((l) => l.link);
  const providerById = new Map(links.map((l) => [l.provider.id, l.provider]));

  const [tiers, usdToInrRate] = await Promise.all([loadActivePricingTiers(), getUsdToInrRate()]);
  const effective = resolveEffectivePricing(row.model, row.pricing, row.model.pricingTier ? tiers.get(row.model.pricingTier) ?? null : null, usdToInrRate);
  const dto = toModelDto(row.model, row.pricing, row.caps, row.providerSlug ?? "", row.providerName ?? "", linkRows, providerById, effective);
  const limitsRow = (await db.select().from(modelLimits).where(eq(modelLimits.modelId, row.model.id)))[0] ?? null;

  return {
    model: dto,
    limits: limitsRow ? { perMinute: limitsRow.perMinute, perHour: limitsRow.perHour, perDay: limitsRow.perDay, concurrency: limitsRow.concurrency, queuePriority: limitsRow.queuePriority } : null,
    // The upstream model id is internal routing detail — never exposed publicly.
    routes: links.map((l) => ({
      providerSlug: l.provider.slug,
      providerName: l.provider.name,
      priority: l.link.priority,
      status: l.link.status,
      healthy: l.provider.status === "active",
    })).sort((a, b) => a.priority - b.priority),
  };
}

export function toModelDto(
  m: typeof models.$inferSelect,
  pricing: typeof modelPricing.$inferSelect | null,
  caps: typeof modelCapabilities.$inferSelect | null,
  providerSlug: string,
  providerName: string,
  links: Array<typeof modelProviders.$inferSelect>,
  providerById: Map<string, typeof providers.$inferSelect>,
  effective?: EffectivePricing,
): ModelDto {
  const servingLinks = links.filter((l) => l.status !== "disabled");
  const available = servingLinks.some((l) => {
    const p = providerById.get(l.providerId);
    return p && p.status === "active" && l.status === "active";
  });
  const price: ModelPricing = effective?.pricing ?? {
    inputPerMillion: pricing?.inputPerMillion ?? 0,
    outputPerMillion: pricing?.outputPerMillion ?? 0,
    cachedInputPerMillion: pricing?.cachedInputPerMillion ?? undefined,
    currency: "INR",
  };
  const capabilities: ModelCapabilities = {
    modalities: (caps?.modalities as ModelCapabilities["modalities"]) ?? ["text"],
    streaming: caps?.streaming ?? true,
    toolCalls: caps?.toolCalls ?? false,
    structuredOutputs: caps?.structuredOutputs ?? false,
    reasoning: caps?.reasoning ?? false,
    vision: caps?.vision ?? false,
    imageGeneration: caps?.imageGeneration ?? false,
    audio: caps?.audio ?? false,
    jsonMode: caps?.jsonMode ?? true,
  };
  return {
    id: m.id,
    slug: m.slug,
    name: m.name,
    description: m.description,
    providerName: providerName || "ProRouter",
    providerSlug: providerSlug || "prorouter",
    type: m.type,
    status: m.status,
    isFree: m.isFree,
    pricing: price,
    pricingTier: effective?.tierSlug ?? null,
    pricingTierName: effective?.tierName ?? null,
    capabilities,
    contextWindow: m.contextWindow,
    maxOutputTokens: m.maxOutputTokens,
    rank: m.rank,
    popularity: m.popularity,
    rating: m.rating,
    latencyMs: null,
    throughputTps: null,
    uptimePercent: null,
    available,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  };
}

export async function listProviders(): Promise<ProviderDto[]> {
  const db = await getDb();
  const providerRows = await db.select().from(providers);
  const linkRows = await db.select().from(modelProviders);
  const healthRows = await db.select().from(providerHealth).orderBy(desc(providerHealth.checkedAt)).limit(500);
  return providerRows
    .map((p) => {
      const links = linkRows.filter((l) => l.providerId === p.id);
      const modelCount = new Set(links.map((l) => l.modelId)).size;
      const pHealth = healthRows.filter((h) => h.providerId === p.id);
      const uptimePercent =
        pHealth.length > 0
          ? Number(((pHealth.filter((h) => h.available).length / pHealth.length) * 100).toFixed(1))
          : null;
      const latencies = pHealth.map((h) => h.latencyMs).filter((ms): ms is number => typeof ms === "number" && ms > 0);
      const avgLatencyMs =
        latencies.length > 0
          ? Math.round(latencies.reduce((sum, ms) => sum + ms, 0) / latencies.length)
          : null;
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        region: p.region,
        status: p.status,
        modelCount,
        uptimePercent,
        avgLatencyMs,
        throughputTps: null,
        priority: p.priority,
        supportedCapabilities: p.capabilities,
        retentionPolicy: p.retentionPolicy,
        description: p.description,
      } satisfies ProviderDto;
    })
    .sort((a, b) => a.priority - b.priority);
}

export async function getProviderDetail(slug: string) {
  const db = await getDb();
  const p = (await db.select().from(providers).where(eq(providers.slug, slug)))[0];
  if (!p) return null;
  const links = await db
    .select({ link: modelProviders, model: models })
    .from(modelProviders)
    .innerJoin(models, eq(models.id, modelProviders.modelId))
    .where(eq(modelProviders.providerId, p.id));
  const healthRows = await db.select().from(providerHealth).where(eq(providerHealth.providerId, p.id)).orderBy(desc(providerHealth.checkedAt)).limit(1);
  return {
    provider: {
      id: p.id,
      slug: p.slug,
      name: p.name,
      description: p.description,
      region: p.region,
      status: p.status,
      priority: p.priority,
      retentionPolicy: p.retentionPolicy,
      capabilities: p.capabilities,
      lastHealthAt: p.lastHealthAt?.toISOString() ?? null,
      healthMessage: p.healthMessage,
    },
    // Upstream model ids are internal routing detail — never exposed publicly.
    models: links.map((l) => ({ slug: l.model.slug, name: l.model.name, isFree: l.model.isFree, status: l.link.status, priority: l.link.priority })),
    lastHealth: healthRows[0] ? { available: healthRows[0].available, latencyMs: healthRows[0].latencyMs, message: healthRows[0].message, checkedAt: healthRows[0].checkedAt.toISOString() } : null,
  };
}