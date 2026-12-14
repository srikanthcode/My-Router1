import { describe, expect, it } from "vitest";
import { BackendModelRegistry, ModelProfileRegistry } from "@pro/routing";

describe("Consolidated Backend Models & Frontend Alias Routing", () => {
  it("categorizes verified consolidated backend models into powerful and medium/fast tiers", () => {
    const verified = BackendModelRegistry.getVerifiedConsolidated();
    expect(verified.length).toBeGreaterThanOrEqual(15);

    const powerful = BackendModelRegistry.getByTier("powerful");
    const medium = BackendModelRegistry.getByTier("medium");
    expect(powerful.length).toBeGreaterThanOrEqual(6);
    expect(medium.length).toBeGreaterThanOrEqual(8);

    const providers = new Set(verified.map((b) => b.provider));
    expect(providers.has("ovh-kepler")).toBe(true);
    expect(providers.has("blockrun")).toBe(true);
    expect(providers.has("aihorde")).toBe(true);
  });

  it("maps all curated frontend model profiles onto verified consolidated backend models", () => {
    const all = ModelProfileRegistry.getAll();
    expect(all.length).toBeGreaterThanOrEqual(35);

    const gpt41 = ModelProfileRegistry.get("gpt-4.1");
    expect(gpt41?.routingPolicy.primaryBackend).toBe("ovh-kepler/Qwen3.5-397B-A17B");
    expect(gpt41?.routingPolicy.finalFallback).toBe("aihorde/koboldcpp/debug-Gemma-4-E2B-it-ARA-Abliterated.i1");

    const vision = ModelProfileRegistry.get("gpt-4o-vision");
    expect(vision?.routingPolicy.primaryBackend).toBe("ovh-kepler/Qwen2.5-VL-72B-Instruct");

    const deepseek = ModelProfileRegistry.get("deepseek-v4.1-flash");
    expect(deepseek?.routingPolicy.primaryBackend).toBe("ovh-kepler/DeepSeek-V4.1-Flash-1017");

    for (const p of all) {
      expect(
        p.routingPolicy.primaryBackend.startsWith("ovh-kepler/") ||
          p.routingPolicy.primaryBackend.startsWith("blockrun/") ||
          p.routingPolicy.primaryBackend.startsWith("aihorde/"),
      ).toBe(true);
    }
  });
});
