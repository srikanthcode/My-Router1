import type { FastifyInstance } from "fastify";
import { requireUser, resolveSessionUser } from "../lib/auth.js";
import {
  awardPendingReferralOnSignIn,
  extractValidReferralCookieCode,
  getReferralDashboardSummary,
  resolveReferralCodeOwner,
  setReferralCookie,
} from "../lib/referral.js";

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
    const { code } = request.params as { code: string };
    const owner = await resolveReferralCodeOwner(code).catch(() => null);
    return { valid: Boolean(owner), code: owner?.referralCode ?? null };
  });

  const getMyReferralsHandler = async (request: any) => {
    const user = await requireUser(request);
    // Safety recovery: if any pending reward belongs to this user's own signup or previous retry, leave clean;
    // returns current referrer's permanent code, share URL, lifetime earned vs spendable balance & privacy-safe history.
    return await getReferralDashboardSummary(user.id);
  };
  app.get("/referrals/me", getMyReferralsHandler);
  app.get("/api/referrals/me", getMyReferralsHandler);

  app.post("/referrals/claim-pending", async (request) => {
    const user = await requireUser(request);
    const res = await awardPendingReferralOnSignIn(user.id).catch(() => ({ rewarded: false }));
    return res;
  });
}
