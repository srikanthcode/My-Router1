/**
 * ProRouter Automated Provider & Model Audit Tool (`npm run pro:audit`)
 *
 * Discovers all providers configured in `.env`, probes their model discovery
 * endpoints without exposing any credentials, and summarizes capabilities
 * from the centralized routing registry.
 */

import fs from "node:fs";
import path from "node:path";
import { VERIFIED_BACKEND_MODELS } from "../packages/routing/src/backend-registry.js";
import { CURATED_MODELS } from "../packages/routing/src/model-alias-registry.js";

interface EnvProvider {
  name: string;
  baseUrl: string;
  hasKey: boolean;
  apiKey?: string;
}

function parseEnvFile(envPath: string): Record<string, string> {
  if (!fs.existsSync(envPath)) return {};
  const raw = fs.readFileSync(envPath, "utf8");
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (key && val) out[key] = val;
  }
  return out;
}

function discoverEnvProviders(env: Record<string, string>): EnvProvider[] {
  const providers: EnvProvider[] = [];
  const seenUrls = new Set<string>();

  for (const [key, val] of Object.entries(env)) {
    if (key.startsWith("PROVIDER_") && key.endsWith("_BASE_URL")) {
      const id = key.replace(/^PROVIDER_/, "").replace(/_BASE_URL$/, "");
      const keyVar = `PROVIDER_${id}_API_KEY`;
      const rawKey = env[keyVar] || "";
      const firstKey = rawKey.split(",")[0]?.trim() || "";
      const url = val.replace(/\/+$/, "");
      if (!seenUrls.has(url)) {
        seenUrls.add(url);
        providers.push({
          name: id.toLowerCase(),
          baseUrl: url,
          hasKey: Boolean(firstKey),
          apiKey: firstKey || undefined,
        });
      }
    }
  }

  return providers;
}

async function probeProvider(p: EnvProvider): Promise<{
  name: string;
  baseUrl: string;
  status: string;
  modelCount: number;
}> {
  const candidates = p.baseUrl.endsWith("/v1") || p.baseUrl.endsWith("/openai")
    ? [`${p.baseUrl}/models`]
    : [`${p.baseUrl}/v1/models`, `${p.baseUrl}/models`];

  const headers: Record<string, string> = { Accept: "application/json" };
  if (p.apiKey) headers["Authorization"] = `Bearer ${p.apiKey}`;

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const data = (await res.json()) as { data?: unknown[]; models?: unknown[] };
        const list = Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data?.models)
            ? data.models
            : [];
        return { name: p.name, baseUrl: p.baseUrl, status: "WORKING", modelCount: list.length };
      }
      if (res.status === 401 || res.status === 403) {
        return { name: p.name, baseUrl: p.baseUrl, status: `AUTH_REQUIRED (${res.status})`, modelCount: 0 };
      }
    } catch {
      // try next candidate
    }
  }
  return { name: p.name, baseUrl: p.baseUrl, status: "UNREACHABLE", modelCount: 0 };
}

async function main() {
  const envPath = path.resolve(process.cwd(), ".env");
  const env = parseEnvFile(envPath);
  const providers = discoverEnvProviders(env);

  console.log("=== ProRouter Provider & Model Audit ===\n");
  console.log(`Discovered ${providers.length} PROVIDER_*_BASE_URL entries in .env\n`);

  const results = await Promise.all(providers.map(probeProvider));
  for (const r of results) {
    console.log(
      `- ${r.name.padEnd(22)} | ${r.status.padEnd(20)} | models: ${String(r.modelCount).padStart(4)} | ${r.baseUrl}`
    );
  }

  const backends = Object.values(VERIFIED_BACKEND_MODELS);
  const caps = {
    text: backends.filter((b) => b.capabilities.general_intelligence === "supported").length,
    coding: backends.filter((b) => b.capabilities.coding === "supported").length,
    reasoning: backends.filter((b) => b.capabilities.reasoning === "supported").length,
    tools: backends.filter((b) => b.supportsNativeTools).length,
    vision: backends.filter((b) => b.supportsVision).length,
    longContext: backends.filter((b) => b.contextWindow >= 128000).length,
  };

  console.log("\n=== Registry Capability Summary ===");
  console.log(`Curated Models:          ${CURATED_MODELS.length}`);
  console.log(`Verified Backend Models: ${backends.length}`);
  console.log(`  Text / General:        ${caps.text}`);
  console.log(`  Coding:                ${caps.coding}`);
  console.log(`  Reasoning:             ${caps.reasoning}`);
  console.log(`  Tool Calling:          ${caps.tools}`);
  console.log(`  Vision:                ${caps.vision}`);
  console.log(`  Long Context (128K+):  ${caps.longContext}`);
}

main().catch((err) => {
  console.error("Audit failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
