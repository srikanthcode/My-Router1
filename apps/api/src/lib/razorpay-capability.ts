import { ApiError, env } from "@pro/shared";

export type RazorpayInternationalMode = "auto" | "true" | "false";

export interface RazorpayCapabilityResult {
  usdCheckoutSupported: boolean;
  mode: RazorpayInternationalMode;
  source: "env_override" | "razorpay_methods" | "missing_credentials" | "test_default" | "error_fallback";
}

const CAPABILITY_CACHE_TTL_MS = 5 * 60_000;
const CAPABILITY_ERROR_TTL_MS = 60_000;

interface CacheEntry {
  result: RazorpayCapabilityResult;
  expiresAt: number;
}

const capabilityCache = new Map<string, CacheEntry>();
const inFlightProbes = new Map<string, Promise<RazorpayCapabilityResult>>();

export class InternationalPaymentsDisabledError extends ApiError {
  constructor(
    message = "USD / International card payments are pending activation on this merchant account. Switch to INR to pay via UPI, domestic Card, or NetBanking.",
  ) {
    super("invalid_request", message, { details: { code: "international_payments_disabled" } });
    Object.defineProperty(this, "code", {
      value: "international_payments_disabled",
      enumerable: true,
      configurable: true,
    });
  }
}

export function resetRazorpayCapabilityCache(): void {
  capabilityCache.clear();
  inFlightProbes.clear();
}

function resolveMode(): RazorpayInternationalMode {
  const raw = process.env.RAZORPAY_INTERNATIONAL_ENABLED?.trim().toLowerCase();
  if (raw === "true") return "true";
  if (raw === "false") return "false";
  if (raw === "auto") return "auto";
  return env.razorpayInternationalEnabled;
}

function resolveKeyId(): string {
  return process.env.RAZORPAY_KEY_ID?.trim() || env.razorpayKeyId;
}

function hasEnabledInternationalFlag(val: unknown): boolean {
  if (val === true) return true;
  if (!val || typeof val !== "object") return false;
  return Object.keys(val as Record<string, unknown>).length > 0;
}

/**
 * Resolves whether USD / international card checkout is supported on the active
 * Razorpay merchant account.
 * - `RAZORPAY_INTERNATIONAL_ENABLED="true"` -> `true`
 * - `RAZORPAY_INTERNATIONAL_ENABLED="false"` -> `false`
 * - `"auto"` -> cached read-only check via `GET /v1/methods?key_id=...` inspecting `international`
 *   (fails safe to `false` if unavailable, unapproved, or credentials missing).
 */
export async function getRazorpayCapability(
  options: { fetchImpl?: typeof fetch; forceRefresh?: boolean } = {},
): Promise<RazorpayCapabilityResult> {
  const mode = resolveMode();
  if (mode === "true") {
    return { usdCheckoutSupported: true, mode, source: "env_override" };
  }
  if (mode === "false") {
    return { usdCheckoutSupported: false, mode, source: "env_override" };
  }

  const keyId = resolveKeyId();
  if (!keyId) {
    return { usdCheckoutSupported: false, mode, source: "missing_credentials" };
  }

  if (process.env.VITEST && !options.fetchImpl) {
    return { usdCheckoutSupported: false, mode, source: "test_default" };
  }

  const useCache = !options.fetchImpl && !options.forceRefresh;
  if (useCache) {
    const cached = capabilityCache.get(keyId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }
    const existingProbe = inFlightProbes.get(keyId);
    if (existingProbe) return existingProbe;
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const probe = (async (): Promise<RazorpayCapabilityResult> => {
    try {
      const res = await fetchImpl(
        `https://api.razorpay.com/v1/methods?key_id=${encodeURIComponent(keyId)}`,
        {
          method: "GET",
          signal: AbortSignal.timeout(5_000),
        },
      );
      if (!res.ok) {
        const result: RazorpayCapabilityResult = {
          usdCheckoutSupported: false,
          mode,
          source: "error_fallback",
        };
        if (!options.fetchImpl) {
          capabilityCache.set(keyId, { result, expiresAt: Date.now() + CAPABILITY_ERROR_TTL_MS });
        }
        return result;
      }
      const data = (await res.json()) as {
        international?: unknown;
        ach?: unknown;
        intl_bank_transfer?: unknown;
        apple_pay_provider?: { is_apple_pay_enabled?: boolean };
      };
      let supported =
        hasEnabledInternationalFlag(data?.international) ||
        hasEnabledInternationalFlag(data?.ach) ||
        hasEnabledInternationalFlag(data?.intl_bank_transfer) ||
        Boolean(data?.apple_pay_provider?.is_apple_pay_enabled);

      // Razorpay may omit `international` on /v1/methods even when multi-currency USD
      // orders are LIVE. Fall back to a direct authenticated USD order check if secret is present.
      const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || env.razorpayKeySecret;
      if (!supported && keySecret && !options.fetchImpl) {
        try {
          const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
          const orderRes = await fetchImpl("https://api.razorpay.com/v1/orders", {
            method: "POST",
            headers: {
              Authorization: `Basic ${auth}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ amount: 100, currency: "USD", receipt: "usd_cap_probe" }),
            signal: AbortSignal.timeout(5_000),
          });
          supported = orderRes.ok;
        } catch {
          supported = false;
        }
      }

      const result: RazorpayCapabilityResult = {
        usdCheckoutSupported: supported,
        mode,
        source: "razorpay_methods",
      };
      if (!options.fetchImpl) {
        capabilityCache.set(keyId, { result, expiresAt: Date.now() + CAPABILITY_CACHE_TTL_MS });
      }
      return result;
    } catch {
      const result: RazorpayCapabilityResult = {
        usdCheckoutSupported: false,
        mode,
        source: "error_fallback",
      };
      if (!options.fetchImpl) {
        capabilityCache.set(keyId, { result, expiresAt: Date.now() + CAPABILITY_ERROR_TTL_MS });
      }
      return result;
    } finally {
      if (!options.fetchImpl) {
        inFlightProbes.delete(keyId);
      }
    }
  })();

  if (useCache) {
    inFlightProbes.set(keyId, probe);
  }
  return probe;
}

export async function isUsdCheckoutSupported(
  options: { fetchImpl?: typeof fetch; forceRefresh?: boolean } = {},
): Promise<boolean> {
  const res = await getRazorpayCapability(options);
  return res.usdCheckoutSupported;
}
