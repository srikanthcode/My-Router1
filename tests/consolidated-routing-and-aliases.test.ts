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

  it("maps curated frontend model profiles onto registered backend models", () => {
    const all = ModelProfileRegistry.getAll();
    expect(all.length).toBeGreaterThanOrEqual(15);

    const gpt41 = ModelProfileRegistry.get("gpt-4.1");
    expect(gpt41?.routingPolicy.primaryBackend).toBeTruthy();
    expect(gpt41?.routingPolicy.finalFallback).toBeTruthy();

    const vision = ModelProfileRegistry.get("gpt-4o");
    expect(vision?.capabilities.vision).toBe("supported");

    const deepseek = ModelProfileRegistry.get("deepseek-v4.1-flash");
    expect(deepseek?.routingPolicy.primaryBackend).toBeTruthy();

    for (const p of all) {
      expect(p.routingPolicy.primaryBackend.length).toBeGreaterThan(3);
    }
  });
});
