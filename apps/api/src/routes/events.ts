import type { FastifyInstance, FastifyRequest } from "fastify";
import { eventHub } from "../lib/events.js";
import { resolveApiKey, resolveSessionUser } from "../lib/auth.js";
import { getAvailableBalance, getBalance } from "../lib/wallet.js";
import { formatMoney, ApiError } from "@pro/shared";

async function authenticateEventStream(request: FastifyRequest) {
  // 1. Try session cookie first (Browser EventSource withCredentials: true)
  const sessionUser = await resolveSessionUser(request);
  if (sessionUser) return sessionUser;

  // 2. Try Authorization Bearer / x-api-key header (never query-string ?token= to avoid URL/log leaks)
  const keyAuth = await resolveApiKey(request);
  if (keyAuth) return keyAuth.user;

  throw new ApiError("unauthenticated", "Authentication required to subscribe to dashboard events.");
}

export async function eventRoutes(app: FastifyInstance) {
  const handler = async (request: FastifyRequest, reply: any) => {
    const user = await authenticateEventStream(request);

    // Disable Node HTTP socket idle timeout for long-lived SSE stream
    request.raw.setTimeout?.(0);
    reply.raw.setTimeout?.(0);

    // Set SSE response headers
    reply.raw.setHeader("Content-Type", "text/event-stream");
    reply.raw.setHeader("Cache-Control", "no-cache, no-transform");
    reply.raw.setHeader("Connection", "keep-alive");
    reply.raw.setHeader("X-Accel-Buffering", "no");
    reply.raw.flushHeaders();

    const lastEventId = request.headers["last-event-id"] as string | undefined;
    const unsubscribe = eventHub.subscribe(user.id, reply, lastEventId);

    try {
      // Immediately push initial wallet snapshot
      const [balancePaise, availablePaise] = await Promise.all([
        getBalance(user.id),
        getAvailableBalance(user.id),
      ]);

      if (!reply.raw.destroyed && !reply.raw.writableEnded) {
        reply.raw.write(
          `event: wallet.balance.updated\ndata: ${JSON.stringify({
            balancePaise,
            availablePaise,
            balanceFormatted: formatMoney(balancePaise),
            currency: "INR",
          })}\n\n`,
        );
      }

      // Resolve cleanly when the client disconnects so the Fastify route never leaks
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          reply.raw.off?.("close", finish);
          reply.raw.off?.("error", finish);
          unsubscribe();
          resolve();
        };
        reply.raw.on("close", finish);
        reply.raw.on("error", finish);
        if (reply.raw.destroyed || reply.raw.writableEnded) {
          finish();
        }
      });
    } catch (err) {
      unsubscribe();
      throw err;
    }
  };

  app.get("/dashboard/events", handler);
  app.get("/v1/dashboard/events", handler);
}
