import type { FrontendModelProfile, ModelCategory, ProfileStatus } from "./types.js";
import { getUsdToInrRate, usdToPaise } from "@pro/shared";
import { generateProfiles } from "./catalog-generator.js";

export interface ResolvedInrPricing {
  inputPerMillion: number;
  outputPerMillion: number;
  cachedInputPerMillion?: number;
  currency: "INR";
}

/**
 * Model Profile Registry (§4, §9).
 * Maintains all 500+ frontend model profiles with indexed lookup.
 */
export class ModelProfileRegistry {
  private static profiles: FrontendModelProfile[] = generateProfiles();
  private static profileMap = new Map<string, FrontendModelProfile>(
    ModelProfileRegistry.profiles.map((p) => [p.id.toLowerCase(), p])
  );
  private static categoryMap = new Map<ModelCategory, FrontendModelProfile[]>();

  static {
    for (const p of this.profiles) {
      const list = this.categoryMap.get(p.category) || [];
      list.push(p);
      this.categoryMap.set(p.category, list);
    }
  }

  public static has(id: string): boolean {
    return this.profileMap.has(id.toLowerCase().trim());
  }

  public static get(id: string): FrontendModelProfile | undefined {
    return this.profileMap.get(id.toLowerCase().trim());
  }

  public static getAll(): FrontendModelProfile[] {
    return this.profiles;
  }

  public static count(): number {
    return this.profiles.length;
  }

  public static getByCategory(category: ModelCategory): FrontendModelProfile[] {
    return this.categoryMap.get(category) || [];
  }

  /**
   * Resolve INR paise pricing for a profile (never returning ₹0 when paid USD prices exist).
   */
  public static getPricingInr(
    idOrProfile: string | FrontendModelProfile,
    usdToInrRate = getUsdToInrRate()
  ): ResolvedInrPricing | null {
    const profile = typeof idOrProfile === "string" ? this.get(idOrProfile) : idOrProfile;
    if (!profile) return null;

    const usd = profile.customerPricingUsd;
    const inr = profile.customerPricingInr;

    const inputPerMillion =
      usd && usd.inputPerMillion > 0
        ? usdToPaise(usd.inputPerMillion, usdToInrRate)
        : (inr?.inputPerMillion ?? 0);
    const outputPerMillion =
      usd && usd.outputPerMillion > 0
        ? usdToPaise(usd.outputPerMillion, usdToInrRate)
        : (inr?.outputPerMillion ?? 0);
    const cachedInputPerMillion =
      usd?.cachedInputPerMillion !== undefined && usd.cachedInputPerMillion > 0
        ? usdToPaise(usd.cachedInputPerMillion, usdToInrRate)
        : inr?.cachedInputPerMillion;

    return {
      inputPerMillion,
      outputPerMillion,
      ...(cachedInputPerMillion !== undefined ? { cachedInputPerMillion } : {}),
      currency: "INR",
    };
  }

  public static filter(opts: {
    category?: ModelCategory;
    status?: ProfileStatus;
    freeOnly?: boolean;
    query?: string;
  }): FrontendModelProfile[] {
    let result = this.profiles;

    if (opts.category) {
      result = result.filter((p) => p.category === opts.category);
    }

    if (opts.status) {
      result = result.filter((p) => p.status === opts.status);
    }

    if (opts.freeOnly) {
      result = result.filter((p) => p.isFree);
    }

    if (opts.query) {
      const q = opts.query.toLowerCase().trim();
      result = result.filter(
        (p) =>
          p.id.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    return result;
  }
}
