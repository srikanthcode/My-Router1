import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import robots from "../apps/web/app/robots";
import sitemap from "../apps/web/app/sitemap";
import { buildPageMetadata, NOINDEX_ROBOTS, SITE_URL, stripBrandSuffix } from "../apps/web/lib/seo";
import { getDefaultModelDetail } from "../apps/web/lib/server-api";

describe("ProRouter Technical SEO: robots, sitemap, metadata & model detail", () => {
  it("strips duplicate ProRouter brand suffix and sets self-referencing canonicals", () => {
    expect(stripBrandSuffix("AI Model Directory | ProRouter")).toBe("AI Model Directory");

    const meta = buildPageMetadata({
      title: "AI Model Directory | ProRouter",
      description: "Browse models",
      path: "/models",
    });

    expect(meta.title).toBe("AI Model Directory");
    expect(meta.alternates?.canonical).toBe(`${SITE_URL}/models`);
    expect((meta.robots as { index?: boolean } | undefined)?.index).toBe(true);
  });

  it("applies noindex and omits homepage canonical on private pages", () => {
    const meta = buildPageMetadata({
      title: "Sign in",
      description: "Sign in to ProRouter",
      path: "/login",
      noindex: true,
    });

    expect(meta.robots).toEqual(NOINDEX_ROBOTS);
    expect(meta.alternates?.canonical).toBeUndefined();
  });

  it("generates production robots.txt allowing public crawl and pointing to sitemap.xml", () => {
    const prevEnv = process.env.VERCEL_ENV;
    delete process.env.VERCEL_ENV;
    try {
      const cfg = robots();
      expect(cfg.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
      const rules = Array.isArray(cfg.rules) ? cfg.rules : [cfg.rules];
      const wildcard = rules.find((r) => r.userAgent === "*");
      expect(wildcard?.allow).toBe("/");
      expect(wildcard?.disallow).toEqual(["/api/", "/v1/", "/dashboard/", "/admin/", "/login", "/signup"]);
    } finally {
      if (prevEnv !== undefined) process.env.VERCEL_ENV = prevEnv;
    }
  });

  it("generates dynamic sitemap.xml with canonical HTTPS URLs and excludes auth/dashboard routes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          items: [
            { slug: "gpt-4.1", status: "active", updatedAt: "2026-12-10T00:00:00.000Z" },
            { slug: "deepseek-v4.1-flash", status: "active", updatedAt: "2026-12-11T00:00:00.000Z" },
            { slug: "disabled-model", status: "disabled" },
          ],
        }),
      })),
    );

    try {
      const entries = await sitemap();
      const urls = entries.map((e) => e.url);

      expect(urls.length).toBeGreaterThan(20);
      expect(new Set(urls).size).toBe(urls.length);
      expect(urls).toContain(SITE_URL);
      expect(urls).toContain(`${SITE_URL}/models`);
      expect(urls).toContain(`${SITE_URL}/models/gpt-4.1`);
      expect(urls).toContain(`${SITE_URL}/models/deepseek-v4.1-flash`);
      expect(urls).not.toContain(`${SITE_URL}/models/disabled-model`);
      expect(urls.some((u) => u.includes("/login") || u.includes("/signup") || u.includes("/dashboard"))).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("returns curated model detail for valid slugs and null (404) for unknown slugs", () => {
    const gpt41 = getDefaultModelDetail("gpt-4.1");
    expect(gpt41).not.toBeNull();
    expect(gpt41?.model.slug).toBe("gpt-4.1");

    const unknown = getDefaultModelDetail("nonexistent-seo-test-404");
    expect(unknown).toBeNull();

    const launchModel = getDefaultModelDetail("deepseek-v4.1-flash-1214-free");
    expect(launchModel).not.toBeNull();
    expect(launchModel?.model.contextWindow).toBe(1_000_000);
  });

  it("includes Bing Webmaster verification tag, BingSiteAuth.xml, and accurate non-stale pricing/India SEO metadata", () => {
    const layoutSource = fs.readFileSync(path.resolve("apps/web/app/layout.tsx"), "utf8");
    expect(layoutSource).toContain('"msvalidate.01": "CC19621EB8538FF28A17CB8810F50924"');
    expect(layoutSource).toContain("google616b6046b33b1d2d");

    const bingXml = fs.readFileSync(path.resolve("apps/web/public/BingSiteAuth.xml"), "utf8");
    expect(bingXml).toContain("<user>CC19621EB8538FF28A17CB8810F50924</user>");

    const pricingSource = fs.readFileSync(path.resolve("apps/web/app/pricing/page.tsx"), "utf8");
    expect(pricingSource).not.toContain("₹199");
    expect(pricingSource).toContain("₹100");
    expect(pricingSource).toContain("₹300");

    const indiaSource = fs.readFileSync(path.resolve("apps/web/app/ai-api-india/page.tsx"), "utf8");
    expect(indiaSource).toContain('path: "/ai-api-india"');
    expect(indiaSource).toContain("INR");
    expect(indiaSource).toContain("UPI");
  });

  it("uses unified Cobalt brand logo/icons and professional SERP metadata without legacy green or stale model copy", () => {
    const iconSvg = fs.readFileSync(path.resolve("apps/web/app/icon.svg"), "utf8");
    expect(iconSvg).not.toContain("#22c55e");
    expect(iconSvg).not.toContain("#052e16");
    expect(iconSvg).toContain("#2B64EB");

    expect(fs.existsSync(path.resolve("apps/web/app/apple-icon.tsx"))).toBe(true);
    expect(fs.existsSync(path.resolve("apps/web/app/opengraph-image.tsx"))).toBe(true);
    expect(fs.existsSync(path.resolve("apps/web/app/manifest.ts"))).toBe(true);

    const homeSource = fs.readFileSync(path.resolve("apps/web/app/page.tsx"), "utf8");
    expect(homeSource).not.toContain("#1 Unified");
    expect(homeSource).not.toContain("Kimi K2.7");
    expect(homeSource).toContain("Unified AI API Gateway (INR, UPI & Free Models)");

    const chatLayout = fs.readFileSync(path.resolve("apps/web/app/chat/layout.tsx"), "utf8");
    expect(chatLayout).not.toContain("Kimi K2.7");

    const statusSource = fs.readFileSync(path.resolve("apps/web/app/status/page.tsx"), "utf8");
    expect(statusSource).not.toContain("Upstream providers");
    expect(statusSource).not.toContain("status.providers");
  });
});
