import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";

const TEST_DB = ".data/auth-persistence-test-db";
process.env.DATABASE_DIR = TEST_DB;
process.env.DATABASE_URL = "";
process.env.AUTH_SECRET = "auth-persistence-secret-key";

let app: FastifyInstance;
let userCookie = "";

describe("Persistent Authentication, Sliding Session Refresh & CSRF Isolation", () => {
  beforeAll(async () => {
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });
    const database = await import("@pro/database");
    await database.runMigrations();
    await database.seedDatabase(false);
    const { buildApp } = await import("../apps/api/src/app.js");
    app = await buildApp();

    const reg = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: {
        email: "persist.dev@gmail.com",
        password: "StrongPassword123!",
        name: "Persist Dev",
      },
    });
    expect(reg.statusCode).toBe(201);
    userCookie = reg.headers["set-cookie"]!.toString().split(";")[0]!;
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    const database = await import("@pro/database");
    await database.closeDb();
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });
  });

  it("maintains session across /auth/me requests and extends session on POST /auth/refresh", async () => {
    const me1 = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: { cookie: userCookie },
    });
    expect(me1.statusCode).toBe(200);
    expect(me1.json().user.email).toBe("persist.dev@gmail.com");
    expect(me1.json().plan.slug).toBe("free");

    const refRes = await app.inject({
      method: "POST",
      url: "/auth/refresh",
      headers: {
        cookie: userCookie,
        origin: "https://www.prorouter.in",
      },
    });
    expect(refRes.statusCode).toBe(200);
    expect(refRes.json().ok).toBe(true);
    expect(refRes.json().expiresAt).toBeTruthy();
    expect(refRes.headers["set-cookie"]).toBeDefined();

    // Original cookie continues working seamlessly for concurrent requests
    const me2 = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: { cookie: userCookie },
    });
    expect(me2.statusCode).toBe(200);
    expect(me2.json().user.email).toBe("persist.dev@gmail.com");
  });

  it("rejects untrusted cross-origin mutations cleanly while allowing prorouter.in & www.prorouter.in", async () => {
    const blocked = await app.inject({
      method: "POST",
      url: "/auth/refresh",
      headers: {
        cookie: userCookie,
        origin: "https://evil-attacker.example.com",
      },
    });
    expect(blocked.statusCode).toBe(403);

    const apexAllowed = await app.inject({
      method: "POST",
      url: "/auth/refresh",
      headers: {
        cookie: userCookie,
        origin: "https://prorouter.in",
      },
    });
    expect(apexAllowed.statusCode).toBe(200);
  });

  it("rejects refresh/me with 401 after explicit logout", async () => {
    const out = await app.inject({
      method: "POST",
      url: "/auth/logout",
      headers: { cookie: userCookie, origin: "https://www.prorouter.in" },
    });
    expect(out.statusCode).toBe(200);

    const meAfter = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: { cookie: userCookie },
    });
    expect(meAfter.statusCode).toBe(401);

    const refAfter = await app.inject({
      method: "POST",
      url: "/auth/refresh",
      headers: { cookie: userCookie, origin: "https://www.prorouter.in" },
    });
    expect(refAfter.statusCode).toBe(401);
  });
});
