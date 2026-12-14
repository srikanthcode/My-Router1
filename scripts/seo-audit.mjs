#!/usr/bin/env node
/**
 * ProRouter Technical SEO Audit Script (Phase 13)
 * Usage:
 *   npm run seo:audit
 *   npm run seo:audit -- --base-url=http://127.0.0.1:3099 --out=reports/seo-audit-after.json
 *   npm run seo:audit -- --base-url=https://www.prorouter.in --out=reports/seo-audit-before.json
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const prefix = `--${name}=`;
  const match = args.find((a) => a.startsWith(prefix));
  return match ? match.slice(prefix.length) : fallback;
}

const baseUrl = getArg("base-url", process.env.SEO_AUDIT_BASE_URL || "https://www.prorouter.in").replace(/\/+$/, "");
const outJsonPath = getArg("out", "reports/seo-audit-after.json");
const concurrency = Math.max(1, Math.min(8, Number(getArg("concurrency", "4")) || 4));
const timeoutMs = Math.max(2000, Number(getArg("timeout-ms", "15000")) || 15000);

const SEED_PATHS = [
  "/",
  "/models",
  "/models/gpt-4.1",
  "/models/gpt-4o",
  "/models/claude-sonnet",
  "/models/claude-3.5-sonnet",
  "/models/claude-opus-5",
  "/models/gemini-pro",
  "/models/grok-2",
  "/models/deepseek-v4.1-flash",
  "/models/qwen3.8-27b",
  "/models/nonexistent-seo-test-404",
  "/providers",
  "/rankings",
  "/pricing",
  "/docs",
  "/status",
  "/changelog",
  "/chat",
  "/terms",
  "/privacy",
  "/security",
  "/refund",
  "/login",
  "/signup",
  "/redeem",
  "/dashboard",
];

const PRIVATE_PREFIXES = ["/dashboard", "/admin", "/login", "/signup", "/redeem", "/auth", "/account", "/settings", "/billing", "/payment", "/checkout"];

function decodeHtml(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function extractTag(html, regex) {
  const m = html.match(regex);
  return m ? decodeHtml(m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")) : "";
}

function extractLinks(html, origin) {
  const links = new Set();
  const re = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const raw = m[1].trim();
    if (!raw || raw.startsWith("mailto:") || raw.startsWith("tel:") || raw.startsWith("javascript:")) continue;
    try {
      const u = new URL(raw, origin);
      if (u.origin === origin) {
        links.add(u.pathname + (u.search || ""));
      }
    } catch {
      // ignore invalid href
    }
  }
  return [...links];
}

async function fetchWithRedirects(url, userAgent = "ProRouter-SEO-Audit/1.0 (+https://www.prorouter.in)") {
  const chain = [];
  let current = url;
  const started = Date.now();
  let finalResponse = null;
  let body = "";

  for (let hop = 0; hop < 6; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(current, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "user-agent": userAgent,
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5",
        },
      });
      clearTimeout(timer);
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        chain.push({ url: current, status: res.status, location: loc || "" });
        if (!loc) {
          finalResponse = res;
          break;
        }
        current = new URL(loc, current).toString();
        continue;
      }
      finalResponse = res;
      body = await res.text();
      break;
    } catch (err) {
      clearTimeout(timer);
      return {
        requestedUrl: url,
        finalUrl: current,
        status: 0,
        redirectChain: chain,
        responseTimeMs: Date.now() - started,
        error: err instanceof Error ? err.message : String(err),
        body: "",
        headers: {},
      };
    }
  }

  const headers = {};
  if (finalResponse) {
    for (const [k, v] of finalResponse.headers.entries()) {
      headers[k.toLowerCase()] = v;
    }
  }
  return {
    requestedUrl: url,
    finalUrl: current,
    status: finalResponse ? finalResponse.status : 0,
    redirectChain: chain,
    responseTimeMs: Date.now() - started,
    error: null,
    body,
    headers,
  };
}

function classifyIndexability(urlPath, res, canonical, metaRobots, xRobots) {
  const isPrivate = PRIVATE_PREFIXES.some((p) => urlPath === p || urlPath.startsWith(`${p}/`));
  const hasNoindex = /noindex/i.test(metaRobots) || /noindex/i.test(xRobots);

  if (res.status >= 500 || res.status === 0) return "Server error (5xx)";
  if (res.status === 404) return isPrivate ? "Private/NotFound (404)" : "Not Found (404)";
  if (res.redirectChain.length > 0) return "Redirect";
  if (isPrivate) return hasNoindex ? "Private (Intentionally Excluded)" : "WARNING: Private Page Indexable";
  if (hasNoindex) return "Excluded by noindex tag";
  if (canonical) {
    try {
      const cu = new URL(canonical);
      const ru = new URL(res.finalUrl);
      if (cu.pathname.replace(/\/+$/, "") !== ru.pathname.replace(/\/+$/, "")) {
        return "Alternative page with proper canonical tag";
      }
    } catch {
      return "Invalid canonical";
    }
  }
  return "Indexable (200)";
}

async function auditOne(urlPath, sitemapUrls) {
  const targetUrl = `${baseUrl}${urlPath === "/" ? "/" : urlPath}`;
  const res = await fetchWithRedirects(targetUrl);
  const html = res.body || "";
  const title = extractTag(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
  const metaDescription = extractTag(
    html,
    /<meta[^>]*name=["']description["'][^>]*content=["']([\s\S]*?)["'][^>]*>/i,
  ) || extractTag(html, /<meta[^>]*content=["']([\s\S]*?)["'][^>]*name=["']description["'][^>]*>/i);
  const canonicalMatch =
    html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["'][^>]*>/i) ||
    html.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']canonical["'][^>]*>/i);
  const canonical = canonicalMatch ? canonicalMatch[1].trim() : "";
  const metaRobots =
    extractTag(html, /<meta[^>]*name=["']robots["'][^>]*content=["']([^"']+)["'][^>]*>/i) ||
    extractTag(html, /<meta[^>]*content=["']([^"']+)["'][^>]*name=["']robots["'][^>]*>/i);
  const googlebot =
    extractTag(html, /<meta[^>]*name=["']googlebot["'][^>]*content=["']([^"']+)["'][^>]*>/i) ||
    extractTag(html, /<meta[^>]*content=["']([^"']+)["'][^>]*name=["']googlebot["'][^>]*>/i);
  const xRobotsTag = res.headers["x-robots-tag"] || "";
  const h1 = extractTag(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const hasAppError =
    /Something went wrong|We couldn(?:'|&#39;|&apos;)t load this section properly|Minified React error/i.test(html);
  const duplicateBrand = /\|\s*ProRouter\s*\|\s*ProRouter/i.test(title);
  const inSitemap = sitemapUrls.has(urlPath === "/" ? "/" : urlPath);
  const classification = classifyIndexability(urlPath, res, canonical, metaRobots, xRobotsTag);

  const issues = [];
  if (res.status >= 500 || res.status === 0) issues.push(`HTTP ${res.status}`);
  if (hasAppError) issues.push("Rendered error boundary / React error");
  if (duplicateBrand) issues.push("Duplicate '| ProRouter' brand suffix in title");
  if (classification === "Alternative page with proper canonical tag") {
    issues.push(`Canonical mismatch (${canonical})`);
  }
  if (classification === "Excluded by noindex tag") {
    issues.push("Unintended noindex on public route");
  }
  if (classification === "WARNING: Private Page Indexable") {
    issues.push("Private/auth route missing noindex");
  }
  if (res.status === 200 && !title) issues.push("Missing <title>");

  const internalLinks = res.status === 200 ? extractLinks(html, new URL(baseUrl).origin) : [];

  return {
    requestedUrl: targetUrl,
    path: urlPath,
    finalUrl: res.finalUrl,
    status: res.status,
    redirectChain: res.redirectChain,
    responseTimeMs: res.responseTimeMs,
    title,
    metaDescription,
    canonical,
    metaRobots,
    googlebot,
    xRobotsTag,
    h1,
    inSitemap,
    internalLinkCount: internalLinks.length,
    internalLinks,
    renderingError: hasAppError ? "Error boundary rendered" : null,
    classification,
    issues,
    recommendedAction: issues.length > 0 ? issues.join("; ") : "None",
  };
}

async function main() {
  const robotsRes = await fetchWithRedirects(`${baseUrl}/robots.txt`);
  const sitemapRes = await fetchWithRedirects(`${baseUrl}/sitemap.xml`);

  const sitemapUrls = new Set();
  const locMatches = (sitemapRes.body || "").matchAll(/<loc>([^<]+)<\/loc>/gi);
  for (const m of locMatches) {
    try {
      const u = new URL(m[1].trim());
      sitemapUrls.add(u.pathname === "/" ? "/" : u.pathname.replace(/\/+$/, ""));
    } catch {
      // ignore
    }
  }

  const allPaths = Array.from(new Set([...SEED_PATHS, ...Array.from(sitemapUrls).slice(0, 40)]));
  const results = [];
  for (let i = 0; i < allPaths.length; i += concurrency) {
    const batch = allPaths.slice(i, i + concurrency);
    const batchRes = await Promise.all(batch.map((p) => auditOne(p, sitemapUrls)));
    results.push(...batchRes);
  }

  // Check discovered internal links (sample up to 40 not yet audited)
  const auditedSet = new Set(results.map((r) => r.path));
  const extraLinks = new Set();
  for (const r of results) {
    for (const l of r.internalLinks) {
      if (!auditedSet.has(l) && !l.startsWith("/api/") && !l.startsWith("/v1/")) {
        extraLinks.add(l);
      }
    }
  }
  const extraList = Array.from(extraLinks).slice(0, 30);
  const brokenLinks = [];
  for (let i = 0; i < extraList.length; i += concurrency) {
    const batch = extraList.slice(i, i + concurrency);
    const batchRes = await Promise.all(batch.map((p) => auditOne(p, sitemapUrls)));
    for (const br of batchRes) {
      if (br.status >= 400 || br.status === 0 || br.renderingError) {
        brokenLinks.push({ url: br.requestedUrl, status: br.status, issue: br.recommendedAction });
      }
    }
  }
  for (const r of results) {
    if ((r.status >= 400 && r.path !== "/models/nonexistent-seo-test-404") || r.status === 0 || r.renderingError) {
      brokenLinks.push({ url: r.requestedUrl, status: r.status, issue: r.recommendedAction });
    }
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    baseUrl,
    robots: {
      status: robotsRes.status,
      contentType: robotsRes.headers["content-type"] || "",
      hasSitemapDirective: /Sitemap:\s*https:\/\/www\.prorouter\.in\/sitemap\.xml/i.test(robotsRes.body || ""),
    },
    sitemap: {
      status: sitemapRes.status,
      contentType: sitemapRes.headers["content-type"] || "",
      urlCount: sitemapUrls.size,
    },
    counts: {
      audited: results.length,
      http200: results.filter((r) => r.status === 200).length,
      http404: results.filter((r) => r.status === 404).length,
      http5xx: results.filter((r) => r.status >= 500 || r.status === 0).length,
      duplicateTitles: results.filter((r) => /\|\s*ProRouter\s*\|\s*ProRouter/i.test(r.title)).length,
      canonicalMismatches: results.filter((r) => r.classification === "Alternative page with proper canonical tag").length,
      unintendedNoindex: results.filter((r) => r.classification === "Excluded by noindex tag").length,
      privateIndexable: results.filter((r) => r.classification === "WARNING: Private Page Indexable").length,
      brokenLinks: brokenLinks.length,
    },
    results: results.map(({ internalLinks, ...rest }) => rest),
    brokenLinks,
  };

  fs.mkdirSync(path.dirname(outJsonPath), { recursive: true });
  fs.writeFileSync(outJsonPath, JSON.stringify(summary, null, 2));

  // Write CSVs and Markdown summary alongside
  const reportsDir = path.dirname(outJsonPath);
  const csvEscape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const idxHeader = "URL,Status,Classification,Title,Canonical,MetaRobots,XRobotsTag,InSitemap,ResponseTimeMs,Issues";
  const idxRows = results.map((r) =>
    [r.requestedUrl, r.status, r.classification, r.title, r.canonical, r.metaRobots, r.xRobotsTag, r.inSitemap, r.responseTimeMs, r.issues.join(" | ")]
      .map(csvEscape)
      .join(","),
  );
  fs.writeFileSync(path.join(reportsDir, "indexability-report.csv"), [idxHeader, ...idxRows].join("\n"));

  const blHeader = "URL,Status,Issue";
  const blRows = brokenLinks.map((b) => [b.url, b.status, b.issue].map(csvEscape).join(","));
  fs.writeFileSync(path.join(reportsDir, "broken-links.csv"), [blHeader, ...blRows].join("\n"));

  const md = [
    `# ProRouter SEO Audit Report (${baseUrl})`,
    `Generated: ${summary.generatedAt}`,
    "",
    "## Summary Counts",
    `- Audited URLs: ${summary.counts.audited}`,
    `- HTTP 200: ${summary.counts.http200}`,
    `- HTTP 404: ${summary.counts.http404}`,
    `- HTTP 5xx / Network: ${summary.counts.http5xx}`,
    `- Duplicate \`| ProRouter\` Titles: ${summary.counts.duplicateTitles}`,
    `- Canonical Mismatches: ${summary.counts.canonicalMismatches}`,
    `- Unintended \`noindex\`: ${summary.counts.unintendedNoindex}`,
    `- Private Pages Indexable: ${summary.counts.privateIndexable}`,
    `- Broken Links: ${summary.counts.brokenLinks}`,
    `- \`/robots.txt\`: HTTP ${summary.robots.status} (sitemap directive: ${summary.robots.hasSitemapDirective})`,
    `- \`/sitemap.xml\`: HTTP ${summary.sitemap.status} (${summary.sitemap.urlCount} URLs)`,
    "",
    "## URL Findings",
    "| Status | URL | Classification | Issues |",
    "|---:|---|---|---|",
    ...results.map((r) => `| ${r.status} | ${r.path} | ${r.classification} | ${r.recommendedAction} |`),
  ].join("\n");
  fs.writeFileSync(path.join(reportsDir, "seo-audit-summary.md"), md);

  console.log(JSON.stringify({ outJsonPath, ...summary.counts, robots: summary.robots, sitemap: summary.sitemap }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
