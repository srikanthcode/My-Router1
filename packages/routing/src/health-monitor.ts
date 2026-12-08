export interface HealthRecord {
  backendId: string;
  provider: string;
  available: boolean;
  latencyMs: number;
  successCount: number;
  failureCount: number;
  lastCheckedAt: number;
  cooldownUntil: number;
  lastError: string | null;
}

export interface RecordSuccessOptions {
  backendId: string;
  provider?: string;
  latencyMs?: number;
}

export interface RecordFailureOptions {
  backendId: string;
  provider?: string;
  error?: string;
  status?: number | string;
  latencyMs?: number;
  cooldownMs?: number;
}

function sanitizeErrorSummary(raw: string): string {
  const cleaned = raw
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [REDACTED]")
    .replace(/(?:sk-ant-|sk-proj-|sk-or-|sk-|gsk_|nbh_|rqsty-|AIza)[A-Za-z0-9._~+/=-]{8,}/g, "[REDACTED_KEY]")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 500 ? `${cleaned.slice(0, 497)}...` : cleaned;
}

/**
 * Provider Health Monitor (§9, §10).
 * Tracks endpoint reachability, failure history, and temporary cooldowns with half-open recovery probes.
 */
export class ProviderHealthMonitor {
  private static healthMap = new Map<string, HealthRecord>();

  private static getOrCreate(backendId: string, provider: string): HealthRecord {
    const key = backendId;
    let record = this.healthMap.get(key);
    if (!record) {
      record = {
        backendId,
        provider,
        available: true,
        latencyMs: 300,
        successCount: 1,
        failureCount: 0,
        lastCheckedAt: Date.now(),
        cooldownUntil: 0,
        lastError: null,
      };
      this.healthMap.set(key, record);
    } else if (provider && record.provider !== provider) {
      record.provider = provider;
    }
    return record;
  }

  private static isRecordAvailable(record: HealthRecord | undefined, now: number): boolean {
    if (!record) return true;
    if (record.cooldownUntil > now) {
      return false;
    }
    // Half-open recovery probe: once cooldown expires, allow a single probe cycle even after circuit open.
    if (!record.available && record.cooldownUntil > 0) {
      return true;
    }
    return record.available;
  }

  public static isAvailable(backendIdOrProvider: string, maybeProvider?: string): boolean {
    const now = Date.now();
    const backendRecord = this.healthMap.get(backendIdOrProvider);
    if (!this.isRecordAvailable(backendRecord, now)) {
      return false;
    }
    if (maybeProvider && maybeProvider !== backendIdOrProvider) {
      const providerRecord = this.healthMap.get(maybeProvider);
      if (!this.isRecordAvailable(providerRecord, now)) {
        return false;
      }
    }
    return true;
  }

  public static recordSuccess(options: RecordSuccessOptions): void;
  public static recordSuccess(backendIdOrProvider: string, latencyMs?: number): void;
  public static recordSuccess(backendId: string, provider: string, latencyMs?: number): void;
  public static recordSuccess(
    backendIdOrProvider: string | RecordSuccessOptions,
    providerOrLatency?: string | number,
    maybeLatency?: number
  ): void {
    let backendId: string;
    let provider: string;
    let latencyMs: number;

    if (typeof backendIdOrProvider === "object") {
      backendId = backendIdOrProvider.backendId;
      provider = backendIdOrProvider.provider ?? backendId;
      latencyMs = backendIdOrProvider.latencyMs ?? 250;
    } else if (typeof providerOrLatency === "string") {
      backendId = backendIdOrProvider;
      provider = providerOrLatency;
      latencyMs = maybeLatency ?? 250;
    } else {
      backendId = backendIdOrProvider;
      provider = backendIdOrProvider;
      latencyMs = typeof providerOrLatency === "number" ? providerOrLatency : 250;
    }

    const record = this.getOrCreate(backendId, provider);
    record.available = true;
    record.failureCount = 0;
    record.successCount++;
    if (Number.isFinite(latencyMs) && latencyMs >= 0) {
      record.latencyMs = Math.round((record.latencyMs * 4 + latencyMs) / 5);
    }
    record.lastCheckedAt = Date.now();
    record.cooldownUntil = 0;
    record.lastError = null;
  }

  public static recordFailure(options: RecordFailureOptions): void;
  public static recordFailure(providerOrBackendId: string, error: string, latencyMs?: number): void;
  public static recordFailure(
    backendId: string,
    provider: string,
    error: string,
    status?: number | string,
    cooldownMs?: number
  ): void;
  public static recordFailure(
    backendIdOrProvider: string | RecordFailureOptions,
    providerOrError?: string,
    errorOrLatency?: string | number,
    _status: number | string = 500,
    cooldownMs = 30000
  ): void {
    let backendId: string;
    let provider: string;
    let error: string;
    let latencyMs: number | undefined;
    let effectiveCooldownMs = cooldownMs;

    if (typeof backendIdOrProvider === "object") {
      backendId = backendIdOrProvider.backendId;
      provider = backendIdOrProvider.provider ?? backendId;
      error = backendIdOrProvider.error || "Unknown error";
      latencyMs = backendIdOrProvider.latencyMs;
      effectiveCooldownMs = backendIdOrProvider.cooldownMs ?? 30000;
    } else if (typeof errorOrLatency === "string") {
      backendId = backendIdOrProvider;
      provider = providerOrError || backendIdOrProvider;
      error = errorOrLatency || "Unknown error";
    } else {
      backendId = backendIdOrProvider;
      provider = backendIdOrProvider;
      error = providerOrError || "Unknown error";
      latencyMs = typeof errorOrLatency === "number" ? errorOrLatency : undefined;
    }

    const record = this.getOrCreate(backendId, provider);
    record.failureCount++;
    record.lastCheckedAt = Date.now();
    record.lastError = sanitizeErrorSummary(String(error));
    if (latencyMs !== undefined && Number.isFinite(latencyMs) && latencyMs >= 0) {
      record.latencyMs = Math.round((record.latencyMs * 4 + latencyMs) / 5);
    }

    record.cooldownUntil = Date.now() + Math.max(0, effectiveCooldownMs);
    if (record.failureCount >= 3) {
      record.available = false;
    }
  }

  public static reset(): void {
    this.healthMap.clear();
  }

  public static getReport(): Record<string, HealthRecord> {
    const obj: Record<string, HealthRecord> = {};
    for (const [k, v] of this.healthMap.entries()) {
      obj[k] = { ...v };
    }
    return obj;
  }
}
