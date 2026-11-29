import { describe, expect, it } from "vitest";
import {
  getAllActivity,
  getPlatformStats,
  getTelemetryOverview,
  getUserDailyFreeTokensUsed,
  getUserUsageSummary,
  recordTelemetryRequest,
} from "../apps/web/lib/telemetry-store";

describe("Live Per-User Usage Isolation & Homepage Aggregate Telemetry", () => {
  it("isolates requests and token counts strictly per user while aggregating 10 users into live platform stats", () => {
    // Reset in-memory telemetry store for deterministic assertion
    (globalThis as any).__PRO_ROUTER_TELEMETRY__ = [];

    // Simulate 10 separate users each sending 1,000,000 tokens today
    for (let i = 1; i <= 10; i++) {
      recordTelemetryRequest({
        userId: `usr_${i}`,
        userEmail: `user${i}@gmail.com`,
        model: i % 2 === 0 ? "qwen3.8-27b" : "deepseek-v4.1-flash",
        provider: "prorouter",
        promptTokens: 400_000,
        completionTokens: 600_000,
        totalTokens: 1_000_000,
        latencyMs: 320,
        costPaise: 0,
        status: "success",
      });
    }

    // Also simulate one extra paid request for user1 specifically
    recordTelemetryRequest({
      userId: "usr_1",
      userEmail: "user1@gmail.com",
      model: "claude-sonnet",
      provider: "requesty",
      promptTokens: 25_000,
      completionTokens: 75_000,
      totalTokens: 100_000,
      latencyMs: 540,
      costPaise: 425,
      status: "success",
    });

    // User 1 should only see User 1's 2 requests (1,100,000 tokens), NEVER Users 2..10
    const user1Usage = getUserUsageSummary({ userId: "usr_1", userEmail: "user1@gmail.com" }, 30);
    expect(user1Usage.today.requests).toBe(2);
    expect(user1Usage.today.inputTokens).toBe(425_000);
    expect(user1Usage.today.outputTokens).toBe(675_000);
    expect(user1Usage.today.totalTokens).toBe(1_100_000);
    expect(user1Usage.today.costPaise).toBe(425);
    expect(user1Usage.byProvider).toHaveLength(2);

    const user1Overview = getTelemetryOverview("Today", "By Model", { userId: "usr_1", userEmail: "user1@gmail.com" });
    expect(user1Overview.today.requests).toBe(2);
    expect(user1Overview.today.tokens).toBe(1_100_000);

    const user1Activity = getAllActivity(25, 0, { userId: "usr_1", userEmail: "user1@gmail.com" });
    expect(user1Activity.total).toBe(2);

    // User 2 should only see User 2's single 1,000,000 token request
    const user2Usage = getUserUsageSummary({ userId: "usr_2", userEmail: "user2@gmail.com" }, 30);
    expect(user2Usage.today.requests).toBe(1);
    expect(user2Usage.today.totalTokens).toBe(1_000_000);
    expect(getUserDailyFreeTokensUsed({ userId: "usr_2", userEmail: "user2@gmail.com" })).toBe(1_000_000);

    // Homepage /public/stats aggregates ALL 10 users live: 10,100,000 tokens across 11 requests & 10 active users today
    const publicStats = getPlatformStats(10);
    expect(publicStats.today.activeUsers).toBe(10);
    expect(publicStats.today.requests).toBe(11);
    expect(publicStats.today.totalTokens).toBe(10_100_000);
    expect(publicStats.allTime.requests).toBe(11);
    expect(publicStats.allTime.totalTokens).toBe(10_100_000);
    expect(publicStats.allTime.totalUsers).toBe(10);
  });
});
