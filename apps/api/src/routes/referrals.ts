import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ApiError } from "@pro/shared";
import { requireSessionUser, resolveSessionUser } from "../lib/auth.js";
import { checkRateLimit } from "../lib/ratelimit.js";
import {
  awardPendingReferralOnSignIn,
  extractValidReferralCookieCode,
  getReferralDashboardSummary,
  resolveReferralCodeOwner,
  setReferralCookie,
} from "../lib/referral.js";

const codeParamsSchema = z.object({
  code: z.string().trim().min(1).max(32),
});

export async function referralRoutes(app: FastifyInstance) {
  /**
   * Public referral link entrypoint: /r/:code
   * - If visitor is already signed in -> never attach/overwrite referrer, redirect to /dashboard
   * - If valid signed pro_ref cookie already exists -> preserve first-touch referral
   * - If code is valid and no valid pro_ref cookie yet -> set HttpOnly signed cookie & redirect to /signup
   * - If code is invalid -> do NOT set cookie, redirect cleanly to /signup so normal registration works
   */
  app.get("/r/:code", async (request, reply) => {
    const { code } = request.params as { code: string };
    const existingSession = await resolveSessionUser(request, reply).catch(() => null);
    if (existingSession) {
      return reply.redirect("/dashboard");
    }

    const alreadyValidCookie = await extractValidReferralCookieCode(request).catch(() => null);
    if (!alreadyValidCookie && code) {
      const owner = await resolveReferralCodeOwner(code).catch(() => null);
      if (owner) {
        setReferralCookie(reply, owner.referralCode);
      }
    }

    return reply.redirect("/signup");
  });

  app.get("/referrals/resolve/:code", async (request) => {
    const ip = request.ip || "unknown";
    const rl = checkRateLimit(`ip:${ip}:referrals:resolve`, 30, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many referral lookup attempts. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const { code } = codeParamsSchema.parse(request.params);
    const owner = await resolveReferralCodeOwner(code).catch(() => null);
    return { valid: Boolean(owner), code: owner?.referralCode ?? null };
  });

  const getMyReferralsHandler = async (request: any) => {
    const user = await requireSessionUser(request);
    // Safety recovery: if any pending reward belongs to this user's own signup or previous retry, leave clean;
    // returns current referrer's permanent code, share URL, lifetime earned vs spendable balance & privacy-safe history.
    return await getReferralDashboardSummary(user.id);
  };
  app.get("/referrals/me", getMyReferralsHandler);
  app.get("/api/referrals/me", getMyReferralsHandler);

  app.post("/referrals/claim-pending", async (request) => {
    const user = await requireSessionUser(request);
    const rl = checkRateLimit(`user:${user.id}:referrals:claim`, 10, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many claim attempts. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const res = await awardPendingReferralOnSignIn(user.id).catch(() => ({ rewarded: false }));
    return res;
  });
}
