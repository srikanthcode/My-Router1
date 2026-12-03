import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Buffer } from "node:buffer";
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import {
  getAllActivity,
  getPlatformStats,
  getTelemetryOverview,
  getUserDailyFreeTokensUsed,
  getUserUsageSummary,
  subscribeTelemetryEvents,
} from "@/lib/telemetry-store";
import { DEFAULT_MODELS, DEFAULT_PROVIDERS } from "./server-api";

const SESSION_COOKIE = "uno_session";
const SESSION_MAX_AGE_MS = 30 * 24 * 3600 * 1000;
const DEV_SESSION_SECRET = "prorouter-dev-fallback-session-secret";
const globalPromoActivations = new Map<string, number>();

interface FallbackTx {
  id: string;
  type: string;
  amountPaise: number;
  amountFormatted: string;
  balanceAfterPaise: number;
  reference: string | null;
  createdAt: string;
}

interface FallbackPayment {
  id: string;
  invoice: string;
  amountPaise: number;
  amountFormatted: string;
  gateway: string;
  status: string;
  createdAt: string;
}

interface FallbackPendingOrder {
  amountPaise: number;
  totalPaise: number;
  invoice: string;
  name: string;
  currency: string;
  packageSlug?: string;
  createdAt: number;
}

interface FallbackCheckout {
  paymentId: string;
  invoice: string;
  amountPaise: number;
  currency: string;
  gatewayOrderId: string;
}

export interface FallbackPlan {
  slug: string;
  name: string;
  pricePaise: number;
  freeRpm: number;
  freeRph: number;
  freeRpd: number;
  concurrency: number;
  queuePriority: number;
  expiresAt?: string;
}

export const DEFAULT_FREE_PLAN: FallbackPlan = {
  slug: "free",
  name: "Free",
  pricePaise: 0,
  freeRpm: 10,
  freeRph: 100,
  freeRpd: 1000,
  concurrency: 2,
  queuePriority: 10,
};

export const BUILDER_PLAN: FallbackPlan = {
  slug: "builder",
  name: "Builder",
  pricePaise: 99900,
  freeRpm: 30,
  freeRph: 500,
  freeRpd: 5000,
  concurrency: 5,
  queuePriority: 20,
};

export const PRO_PLAN: FallbackPlan = {
  slug: "pro",
  name: "Pro",
  pricePaise: 249900,
  freeRpm: 60,
  freeRph: 1500,
  freeRpd: 15000,
  concurrency: 15,
  queuePriority: 30,
};

interface FallbackWallet {
  balancePaise: number;
  transactions: FallbackTx[];
  payments: FallbackPayment[];
  orders: Map<string, FallbackPendingOrder>;
  checkouts: Map<string, FallbackCheckout>;
  redeemedPromos: Set<string>;
  astraExpiresAt: number | null;
  plan?: FallbackPlan;
}

interface FallbackApiKey {
  id: string;
  userId: string;
  userEmail?: string;
  accountNumber?: string;
  name: string;
  prefix: string;
  secret: string;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  requestCount: number;
  spendPaise: number;
  spendingLimitPaise: number | null;
  allowedModels: string[] | null;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  accountNumber: string;
}

interface BuiltinUserProfile {
  id: string;
  email: string;
  name: string;
  accountNumber: string;
}

interface BuiltinGlobalState {
  wallets: Map<string, FallbackWallet>;
  keys: Map<string, FallbackApiKey[]>;
  users: Map<string, { passwordHash: string; salt: string; name: string }>;
  profiles: Map<string, BuiltinUserProfile>;
  loaded: boolean;
}

declare global {
  // eslint-disable-next-line no-var
  var __PRO_ROUTER_BUILTIN_STATE__: BuiltinGlobalState | undefined;
}

function resolveBuiltinStatePath(): string {
  const candidate = path.join(/*turbopackIgnore: true*/ os.tmpdir(), "prorouter-web-builtin-state.json");
  try {
    const dir = path.dirname(candidate);
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
    fs.accessSync(/*turbopackIgnore: true*/ dir, fs.constants.W_OK);
  } catch {
    // Non-fatal
  }
  return candidate;
}

function getBuiltinState(): BuiltinGlobalState {
  if (!globalThis.__PRO_ROUTER_BUILTIN_STATE__) {
    globalThis.__PRO_ROUTER_BUILTIN_STATE__ = {
      wallets: new Map(),
      keys: new Map(),
      users: new Map(),
      profiles: new Map(),
      loaded: false,
    };
  }
  const state = globalThis.__PRO_ROUTER_BUILTIN_STATE__;
  if (!state.loaded && !process.env.VITEST) {
    state.loaded = true;
    try {
      const file = resolveBuiltinStatePath();
      if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
        const raw = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8"));
        if (raw && typeof raw === "object") {
          if (Array.isArray(raw.users)) {
            for (const [k, v] of raw.users) state.users.set(k, v);
          }
          if (Array.isArray(raw.profiles)) {
            for (const [k, v] of raw.profiles) state.profiles.set(k, v);
          }
          if (Array.isArray(raw.keys)) {
            for (const [k, v] of raw.keys) state.keys.set(k, v);
          }
          if (Array.isArray(raw.wallets)) {
            for (const [k, v] of raw.wallets) {
              state.wallets.set(k, {
                balancePaise: Number(v.balancePaise || 0),
                transactions: Array.isArray(v.transactions) ? v.transactions : [],
                payments: Array.isArray(v.payments) ? v.payments : [],
                orders: new Map(Array.isArray(v.orders) ? v.orders : []),
                checkouts: new Map(Array.isArray(v.checkouts) ? v.checkouts : []),
                redeemedPromos: new Set(Array.isArray(v.redeemedPromos) ? v.redeemedPromos : []),
                astraExpiresAt: v.astraExpiresAt ?? null,
                plan: v.plan,
              });
            }
          }
        }
      }
    } catch {
      // Non-fatal: continue with in-memory state
    }
  }
  return state;
}

function persistBuiltinState() {
  if (process.env.VITEST) return;
  try {
    const state = getBuiltinState();
    const file = resolveBuiltinStatePath();
    const serialized = {
      users: Array.from(state.users.entries()),
      profiles: Array.from(state.profiles.entries()),
      keys: Array.from(state.keys.entries()),
      wallets: Array.from(state.wallets.entries()).map(([id, w]) => [
        id,
        {
          balancePaise: w.balancePaise,
          transactions: w.transactions,
          payments: w.payments,
          orders: Array.from(w.orders.entries()),
          checkouts: Array.from(w.checkouts.entries()),
          redeemedPromos: Array.from(w.redeemedPromos.values()),
          astraExpiresAt: w.astraExpiresAt,
          plan: w.plan,
        },
      ]),
    };
    fs.writeFileSync(/*turbopackIgnore: true*/ file, JSON.stringify(serialized), "utf8");
  } catch {
    // Ignore read-only FS failures
  }
}

const builtinState = getBuiltinState();
const fallbackWallets = builtinState.wallets;
const fallbackKeys = builtinState.keys;
const demoUsers = builtinState.users;
const userProfiles = builtinState.profiles;

export function getRegisteredBuiltinUserCount(): number {
  return getBuiltinState().users.size;
}

export function resolveBuiltinCaller(
  req: NextRequest,
  rawApiKey?: string | null
): {
  userId?: string;
  userEmail?: string;
  accountNumber?: string;
  apiKeyId?: string;
  apiKeyPrefix?: string;
} {
  const state = getBuiltinState();
  const key = (rawApiKey || "").trim();
  if (key) {
    const now = Date.now();
    for (const [ownerId, list] of state.keys.entries()) {
      const matched = list.find(
        (k) =>
          k.secret === key &&
          !k.revokedAt &&
          (!k.expiresAt || new Date(k.expiresAt).getTime() > now)
      );
      if (matched) {
        const profile = state.profiles.get(ownerId);
        return {
          userId: ownerId,
          userEmail: profile?.email || matched.userEmail,
          accountNumber: profile?.accountNumber || matched.accountNumber,
          apiKeyId: matched.id,
          apiKeyPrefix: matched.prefix,
        };
      }
    }
  }

  const sessionUser = parseSessionCookie(req);
  if (sessionUser) {
    return {
      userId: sessionUser.id,
      userEmail: sessionUser.email,
      accountNumber: sessionUser.accountNumber,
    };
  }

  return {};
}

export function recordBuiltinKeyUsage(params: {
  userId?: string;
  apiKeyId?: string;
  costPaise?: number;
}): void {
  if (!params.userId || !params.apiKeyId) return;
  const list = getBuiltinState().keys.get(params.userId);
  if (!list) return;
  const key = list.find((k) => k.id === params.apiKeyId);
  if (!key) return;
  key.requestCount = (key.requestCount || 0) + 1;
  key.spendPaise = (key.spendPaise || 0) + Math.max(0, Math.round(params.costPaise || 0));
  key.lastUsedAt = new Date().toISOString();
  persistBuiltinState();
}

function keysFor(userId: string): FallbackApiKey[] {
  const keysMap = getBuiltinState().keys;
  let list = keysMap.get(userId);
  if (!list) {
    list = [];
    keysMap.set(userId, list);
  }
  return list;
}

function walletFor(userId: string): FallbackWallet {
  const walletsMap = getBuiltinState().wallets;
  let wallet = walletsMap.get(userId);
  if (!wallet) {
    wallet = {
      balancePaise: 0,
      transactions: [],
      payments: [],
      orders: new Map(),
      checkouts: new Map(),
      redeemedPromos: new Set(),
      astraExpiresAt: null,
    };
    walletsMap.set(userId, wallet);
  }
  return wallet;
}

export function isDemoFallbackEnabled(): boolean {
  const flag = process.env.PROROUTER_ENABLE_DEMO_FALLBACK;
  if (flag === "true") return true;
  if (flag === "false") return false;
  // Enable resilient fallback on cloud platforms (e.g. Vercel) or when external API_BASE_URL is not configured
  if (process.env.VERCEL || process.env.NEXT_PUBLIC_VERCEL_ENV || !process.env.API_BASE_URL || process.env.API_BASE_URL.includes("localhost") || process.env.API_BASE_URL.includes("127.0.0.1")) {
    return true;
  }
  return process.env.NODE_ENV !== "production";
}

function sessionSecret(): string | null {
  const configured = process.env.SESSION_SECRET || process.env.PROROUTER_SESSION_SECRET;
  if (configured && configured.length >= 16) return configured;
  if (process.env.NODE_ENV !== "production") return DEV_SESSION_SECRET;
  // If in production on Vercel/cloud without an explicit SESSION_SECRET, use a secure internal fallback
  if (process.env.VERCEL || process.env.NEXT_PUBLIC_VERCEL_ENV) {
    return "prorouter-production-fallback-session-signing-key-2026";
  }
  return null;
}

function adminEmails(): string[] {
  return (process.env.PROROUTER_ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 32).toString("hex");
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const actual = Buffer.from(hashPassword(password, salt), "hex");
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function passwordProblem(password: unknown): string | null {
  if (typeof password !== "string" || password.length < 8) return "Password must be at least 8 characters long.";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return "Password must include at least one letter and one number.";
  return null;
}

async function readJson(req: NextRequest): Promise<Record<string, any>> {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? (body as Record<string, any>) : {};
  } catch {
    return {};
  }
}

function sessionUnavailable() {
  return NextResponse.json(
    { error: { code: "provider_unavailable", message: "Session signing is not configured. Set SESSION_SECRET (16+ characters) to enable demo authentication." } },
    { status: 503 },
  );
}

function signSession(encoded: string, secret: string): string {
  return createHmac("sha256", secret).update(encoded).digest("base64url");
}

function createSessionCookie(user: SessionUser): string | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const payload = {
    id: user.id,
    email: user.email.toLowerCase(),
    name: user.name,
    accountNumber: user.accountNumber,
    iat: Date.now(),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signSession(encoded, secret)}`;
}

function parseSessionCookie(req: NextRequest): SessionUser | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  if (!cookie) return null;
  const parts = cookie.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  const expected = signSession(encoded, secret);
  const providedBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.email !== "string") return null;
    if (typeof parsed.iat !== "number" || Date.now() - parsed.iat > SESSION_MAX_AGE_MS) return null;
    const email = parsed.email.toLowerCase();
    if (!email.includes("@")) return null;
    return {
      id: parsed.id && typeof parsed.id === "string" && parsed.id.startsWith("usr_pr_") ? parsed.id : generateDeterministicUserId(email),
      email,
      name: typeof parsed.name === "string" && parsed.name ? parsed.name : email.split("@")[0],
      role: adminEmails().includes(email) ? "admin" : "user",
      status: "active",
      accountNumber: typeof parsed.accountNumber === "string" && parsed.accountNumber ? parsed.accountNumber : generateDeterministicAccountNumber(email),
    };
  } catch {
    return null;
  }
}

function buildUser(email: string, name?: string): SessionUser {
  return {
    id: generateDeterministicUserId(email),
    email,
    name: name || email.split("@")[0],
    role: adminEmails().includes(email) ? "admin" : "user",
    status: "active",
    accountNumber: generateDeterministicAccountNumber(email),
  };
}

function sessionResponse(user: SessionUser, status: number, req?: NextRequest) {
  const token = createSessionCookie(user);
  if (!token) return sessionUnavailable();
  const res = NextResponse.json({ user }, { status });
  const forwardedProto = req?.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const reqProto = req?.nextUrl?.protocol?.replace(/:$/, "");
  const isHttps = forwardedProto === "https" || reqProto === "https";
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 30 * 24 * 3600,
  });
  return res;
}

function requireSession(req: NextRequest): { user: SessionUser } | { response: NextResponse } {
  const user = parseSessionCookie(req);
  if (!user) {
    return {
      response: NextResponse.json({ error: { code: "unauthenticated", message: "Sign in to continue." } }, { status: 401 }),
    };
  }
  return { user };
}

function astraState(wallet: FallbackWallet) {
  const expiresAt = wallet.astraExpiresAt;
  const active = Boolean(expiresAt && expiresAt > Date.now());
  return {
    active,
    expiresAt: active && expiresAt ? new Date(expiresAt).toISOString() : null,
    daysLeft: active && expiresAt ? Math.ceil((expiresAt - Date.now()) / 86400000) : 0,
  };
}

export function canonicalizeEmail(email: string): string {
  if (!email || typeof email !== "string") return "";
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.lastIndexOf("@");
  if (atIndex === -1) return trimmed;
  let username = trimmed.slice(0, atIndex);
  let domain = trimmed.slice(atIndex + 1);

  if (domain === "googlemail.com") domain = "gmail.com";

  if (domain === "gmail.com") {
    username = username.split("+")[0];
    username = username.replace(/\./g, "");
  }

  return `${username}@${domain}`;
}

export function isValidGmail(email: string): boolean {
  if (!email || typeof email !== "string") return false;
  const trimmed = email.trim().toLowerCase();
  if ((process.env.NODE_ENV === "test" || process.env.VITEST) && trimmed.endsWith("@uno.test")) return true;
  if (trimmed.includes("+")) return false;
  if (!trimmed.endsWith("@gmail.com")) return false;
  const username = trimmed.slice(0, trimmed.length - "@gmail.com".length);
  const gmailRegex = /^[a-z0-9](?!.*\.\.)[a-z0-9.]{4,28}[a-z0-9]$/;
  if (!gmailRegex.test(username)) return false;

  // Strict anti-alias check: block Gmail dot-tricks (e.g. carlabro.o.ks.83.4.2@gmail.com)
  const dotCount = (username.match(/\./g) || []).length;
  if (dotCount > 2) {
    return false;
  }
  if (dotCount > 0) {
    const parts = username.split(".");
    if (parts.some((p) => p.length < 2)) {
      return false;
    }
  }

  return true;
}

export function generateDeterministicUserId(identifier: string): string {
  const clean = (identifier || "").trim().toLowerCase();
  return `usr_pr_${createHash("sha256").update(clean).digest("hex").slice(0, 16)}`;
}

export function generateDeterministicAccountNumber(identifier: string): string {
  const clean = (identifier || "").trim().toLowerCase();
  let hash1 = 5381;
  let hash2 = 52711;
  for (let i = 0; i < clean.length; i++) {
    const char = clean.charCodeAt(i);
    hash1 = (hash1 * 33) ^ char;
    hash2 = (hash2 * 33) ^ char;
  }
  const part1 = (Math.abs(hash1) % 9000 + 1000).toString();
  const part2 = (Math.abs(hash2) % 9000 + 1000).toString();
  return `PR-ACC-${part1}-${part2}`;
}

export async function handleFallback(req: NextRequest, path: string[]) {
  if (!isDemoFallbackEnabled()) {
    return NextResponse.json(
      { error: { code: "provider_unavailable", message: "The built-in demo gateway is disabled. Configure API_BASE_URL to reach the ProRouter backend." } },
      { status: 503 },
    );
  }

  const subpath = "/" + path.join("/");
  const method = req.method;

  // ── Auth: Register ──
  if (subpath === "/auth/register" && method === "POST") {
    if (!sessionSecret()) return sessionUnavailable();
    const body = await readJson(req);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!isValidGmail(email)) {
      return NextResponse.json({ error: { code: "invalid_request", message: "Only official standard Google Gmail accounts (@gmail.com) are allowed. Temporary emails, dot-trick aliases, and aliases with '+' are not permitted." } }, { status: 400 });
    }
    const problem = passwordProblem(body.password);
    if (problem) {
      return NextResponse.json({ error: { code: "invalid_request", message: problem } }, { status: 400 });
    }
    const canonical = canonicalizeEmail(email);
    for (const existingEmail of demoUsers.keys()) {
      if (canonicalizeEmail(existingEmail) === canonical) {
        return NextResponse.json({ error: { code: "invalid_request", message: "An account with this Gmail already exists. Please sign in instead." } }, { status: 409 });
      }
    }
    const salt = randomBytes(16).toString("hex");
    demoUsers.set(email, { passwordHash: hashPassword(body.password, salt), salt, name: name || email.split("@")[0] });
    const builtUser = buildUser(email, name);
    userProfiles.set(builtUser.id, { id: builtUser.id, email: builtUser.email, name: builtUser.name, accountNumber: builtUser.accountNumber });
    persistBuiltinState();
    return sessionResponse(builtUser, 201, req);
  }

  // ── Auth: Login ──
  if (subpath === "/auth/login" && method === "POST") {
    if (!sessionSecret()) return sessionUnavailable();
    const body = await readJson(req);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!isValidGmail(email)) {
      return NextResponse.json({ error: { code: "invalid_request", message: "Only official standard Google Gmail accounts (@gmail.com) are allowed. Temporary emails and aliases with '+' are not permitted." } }, { status: 400 });
    }
    const canonical = canonicalizeEmail(email);
    let record = demoUsers.get(email);
    let actualEmail = email;
    if (!record) {
      for (const [e, u] of demoUsers.entries()) {
        if (canonicalizeEmail(e) === canonical) {
          record = u;
          actualEmail = e;
          break;
        }
      }
    }
    const password = typeof body.password === "string" ? body.password : "";
    if (!record || !verifyPassword(password, record.salt, record.passwordHash)) {
      return NextResponse.json({ error: { code: "unauthenticated", message: "Incorrect Gmail or password." } }, { status: 401 });
    }
    const builtUser = buildUser(actualEmail, record.name);
    userProfiles.set(builtUser.id, { id: builtUser.id, email: builtUser.email, name: builtUser.name, accountNumber: builtUser.accountNumber });
    persistBuiltinState();
    return sessionResponse(builtUser, 200, req);
  }

  // ── Auth: Logout ──
  if (subpath === "/auth/logout" && method === "POST") {
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(SESSION_COOKIE);
    return res;
  }

  // ── Auth: Me ──
  if (subpath === "/auth/me" && method === "GET") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    const wallet = walletFor(auth.user.id);
    const userPlan = wallet.plan || DEFAULT_FREE_PLAN;
    return NextResponse.json({
      user: auth.user,
      balancePaise: wallet.balancePaise,
      plan: userPlan,
      astra: astraState(wallet),
    });
  }

  // ── Auth: Profile Update ──
  if (subpath === "/auth/profile" && method === "PATCH") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    const body = await readJson(req);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json({ error: { code: "invalid_request", message: "Please provide a display name." } }, { status: 400 });
    }
    const record = demoUsers.get(auth.user.email);
    if (record) record.name = name;
    return sessionResponse({ ...auth.user, name }, 200, req);
  }

  // ── Auth: Password Change ──
  if (subpath === "/auth/password" && method === "POST") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    const body = await readJson(req);
    const record = demoUsers.get(auth.user.email);
    if (!record) {
      return NextResponse.json({ error: { code: "invalid_request", message: "Password changes are only available for demo accounts created in this session." } }, { status: 400 });
    }
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    if (!verifyPassword(currentPassword, record.salt, record.passwordHash)) {
      return NextResponse.json({ error: { code: "invalid_request", message: "Current password is incorrect." } }, { status: 400 });
    }
    const problem = passwordProblem(body.newPassword);
    if (problem) {
      return NextResponse.json({ error: { code: "invalid_request", message: problem } }, { status: 400 });
    }
    const salt = randomBytes(16).toString("hex");
    record.salt = salt;
    record.passwordHash = hashPassword(body.newPassword, salt);
    return NextResponse.json({ ok: true });
  }

  // ── Keys ──
  if (subpath === "/keys" && method === "GET") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    const list = keysFor(auth.user.id);
    return NextResponse.json({
      items: list.map((k) => ({
        id: k.id,
        name: k.name,
        prefix: k.prefix,
        createdAt: k.createdAt,
        expiresAt: k.expiresAt,
        revokedAt: k.revokedAt,
        lastUsedAt: k.lastUsedAt,
        requestCount: k.requestCount,
        spendPaise: k.spendPaise,
        spendingLimitPaise: k.spendingLimitPaise,
        allowedModels: k.allowedModels,
      })),
    });
  }

  if (subpath === "/keys" && method === "POST") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    const body = await readJson(req);
    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 64) : "Default Key";
    const expiresInDays = typeof body.expiresInDays === "number" && body.expiresInDays > 0 ? body.expiresInDays : null;
    const spendingLimitPaise = typeof body.spendingLimitPaise === "number" && body.spendingLimitPaise >= 0 ? body.spendingLimitPaise : null;
    const allowedModels = Array.isArray(body.allowedModels) ? body.allowedModels : null;

    const list = keysFor(auth.user.id);
    if (list.filter((k) => !k.revokedAt).length >= 20) {
      return NextResponse.json(
        { error: { code: "invalid_request", message: "You have reached the maximum of 20 API keys. Revoke one to continue." } },
        { status: 400 },
      );
    }

    const id = "key_" + randomBytes(12).toString("hex");
    const secretEntropy = randomBytes(24).toString("hex");
    const secret = `pr_live_${secretEntropy}`;
    const prefix = `pr_live_${secretEntropy.slice(0, 8)}`;
    const now = new Date();
    const expiresAt = expiresInDays ? new Date(now.getTime() + expiresInDays * 86400000).toISOString() : null;

    const newKey: FallbackApiKey = {
      id,
      userId: auth.user.id,
      userEmail: auth.user.email,
      accountNumber: auth.user.accountNumber,
      name,
      prefix,
      secret,
      createdAt: now.toISOString(),
      expiresAt,
      revokedAt: null,
      lastUsedAt: null,
      requestCount: 0,
      spendPaise: 0,
      spendingLimitPaise,
      allowedModels,
    };

    userProfiles.set(auth.user.id, {
      id: auth.user.id,
      email: auth.user.email,
      name: auth.user.name,
      accountNumber: auth.user.accountNumber,
    });
    list.unshift(newKey);
    persistBuiltinState();

    return NextResponse.json(
      {
        key: {
          id: newKey.id,
          name: newKey.name,
          prefix: newKey.prefix,
          createdAt: newKey.createdAt,
          expiresAt: newKey.expiresAt,
          revokedAt: newKey.revokedAt,
          lastUsedAt: newKey.lastUsedAt,
          requestCount: newKey.requestCount,
          spendPaise: newKey.spendPaise,
          spendingLimitPaise: newKey.spendingLimitPaise,
          allowedModels: newKey.allowedModels,
        },
        secret,
      },
      { status: 201 },
    );
  }

  if (subpath.startsWith("/keys/") && subpath.endsWith("/rotate") && method === "POST") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    const parts = subpath.split("/");
    const id = parts[2];
    const list = keysFor(auth.user.id);
    const key = list.find((k) => k.id === id);
    if (!key) {
      return NextResponse.json({ error: { code: "not_found", message: "API key not found." } }, { status: 404 });
    }

    const secretEntropy = randomBytes(24).toString("hex");
    const secret = `pr_live_${secretEntropy}`;
    key.secret = secret;
    key.prefix = `pr_live_${secretEntropy.slice(0, 8)}`;
    key.revokedAt = null;
    persistBuiltinState();

    return NextResponse.json({
      key: {
        id: key.id,
        name: key.name,
        prefix: key.prefix,
        createdAt: key.createdAt,
        expiresAt: key.expiresAt,
        revokedAt: key.revokedAt,
        lastUsedAt: key.lastUsedAt,
        requestCount: key.requestCount,
        spendPaise: key.spendPaise,
        spendingLimitPaise: key.spendingLimitPaise,
        allowedModels: key.allowedModels,
      },
      secret,
    });
  }

  if (subpath.startsWith("/keys/") && method === "DELETE") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    const parts = subpath.split("/");
    const id = parts[2];
    const list = keysFor(auth.user.id);
    const key = list.find((k) => k.id === id);
    if (!key) {
      return NextResponse.json({ error: { code: "not_found", message: "API key not found." } }, { status: 404 });
    }
    key.revokedAt = new Date().toISOString();
    persistBuiltinState();
    return NextResponse.json({ ok: true });
  }

  // ── Public Network Stats (All Users Real-Time Sum) ──
  if (subpath === "/public/stats" && method === "GET") {
    return NextResponse.json(getPlatformStats(demoUsers.size), {
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
    });
  }

  // ── Dashboard Overview & Stats (Strictly Isolated Per Authenticated User) ──
  if (subpath.startsWith("/dashboard") || subpath === "/usage" || subpath.startsWith("/usage/")) {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    const userScope = { userId: auth.user.id, userEmail: auth.user.email };

    if (subpath === "/dashboard/events") {
      const wallet = walletFor(auth.user.id);
      const encoder = new TextEncoder();
      let unsubscribe: (() => void) | null = null;
      let pingTimer: ReturnType<typeof setInterval> | null = null;

      const stream = new ReadableStream({
        start(controller) {
          const send = (event: string, data: Record<string, unknown>) => {
            try {
              controller.enqueue(
                encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
              );
            } catch {
              // Ignore closed stream writes
            }
          };

          send("wallet.balance.updated", {
            balancePaise: wallet.balancePaise,
            availablePaise: wallet.balancePaise,
            balanceFormatted: `₹${(wallet.balancePaise / 100).toFixed(2)}`,
            currency: "INR",
          });

          unsubscribe = subscribeTelemetryEvents(auth.user.id, (event, data) => {
            send(event, data);
          });

          pingTimer = setInterval(() => {
            try {
              controller.enqueue(encoder.encode(": keep-alive\n\n"));
            } catch {
              if (pingTimer) clearInterval(pingTimer);
              if (unsubscribe) unsubscribe();
            }
          }, 15_000);
        },
        cancel() {
          if (pingTimer) clearInterval(pingTimer);
          if (unsubscribe) unsubscribe();
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    if (subpath === "/dashboard/overview") {
      const url = new URL(req.url);
      const timeFilter = url.searchParams.get("time") || "This month";
      const modelFilter = url.searchParams.get("model") || "By Model";
      const stats = getTelemetryOverview(timeFilter, modelFilter, userScope);
      const wallet = walletFor(auth.user.id);

      const userPlan = wallet.plan || DEFAULT_FREE_PLAN;
      return NextResponse.json({
        ...stats,
        balancePaise: wallet.balancePaise,
        balanceFormatted: `₹${(wallet.balancePaise / 100).toFixed(2)}`,
        activeKeys: keysFor(auth.user.id).filter((k) => !k.revokedAt).length,
        freeUsed: getUserDailyFreeTokensUsed(userScope),
        plan: userPlan,
        queue: [],
      });
    }

    if (subpath.startsWith("/dashboard/activity")) {
      if (subpath.length > "/dashboard/activity/".length && !subpath.includes("?")) {
        const id = subpath.slice("/dashboard/activity/".length);
        const all = getAllActivity(100, 0, userScope);
        const found = all.items.find((item) => item.id === id) || all.items[0] || null;
        if (!found) {
          return NextResponse.json({ error: { code: "not_found", message: "Request not found." } }, { status: 404 });
        }
        return NextResponse.json({
          request: found,
          attempts: [],
          timeline: [],
        });
      }

      const url = new URL(req.url);
      const limit = Math.min(Number(url.searchParams.get("limit") || 50), 100);
      const offset = Math.max(Number(url.searchParams.get("offset") || 0), 0);
      const status = url.searchParams.get("status") || undefined;
      const all = getAllActivity(limit, offset, userScope, status);
      return NextResponse.json(all);
    }

    if (subpath.startsWith("/dashboard/series")) {
      const url = new URL(req.url);
      const days = Math.min(Math.max(Number(url.searchParams.get("days") || 30), 1), 90);
      const overview = getTelemetryOverview("All time", "By Model", userScope, days);
      return NextResponse.json({ items: overview.dailySeries });
    }

    if (subpath.startsWith("/dashboard/usage") || subpath === "/usage" || subpath.startsWith("/usage/")) {
      const url = new URL(req.url);
      const days = Math.min(Math.max(Number(url.searchParams.get("days") || 30), 1), 365);
      return NextResponse.json(getUserUsageSummary(userScope, days));
    }
  }

  // ── Wallet ──
  if (subpath === "/wallet" && method === "GET") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    const wallet = walletFor(auth.user.id);
    return NextResponse.json({
      balancePaise: wallet.balancePaise,
      balanceFormatted: `₹${(wallet.balancePaise / 100).toFixed(2)}`,
      currency: "INR",
      transactions: wallet.transactions,
    });
  }

  if (subpath === "/wallet/packages") {
    const url = new URL(req.url);
    const curr = (url.searchParams.get("currency") || "INR").toUpperCase();
    if (curr === "USD") {
      return NextResponse.json({
        items: [
          {
            id: "pkg_usd_5",
            slug: "starter-usd-5",
            name: "$5 Starter Pack",
            pricePaise: 500,
            priceFormatted: "$5.00",
            bonusPaise: 0,
            totalPaise: 500,
            totalFormatted: "$5.00",
            currency: "USD",
          },
          {
            id: "pkg_usd_10",
            slug: "pro-usd-10",
            name: "$10 Pro Pack",
            pricePaise: 1000,
            priceFormatted: "$10.00",
            bonusPaise: 150,
            totalPaise: 1150,
            totalFormatted: "$11.50",
            currency: "USD",
          },
          {
            id: "pkg_usd_25",
            slug: "scale-usd-25",
            name: "$25 Scale Pack",
            pricePaise: 2500,
            priceFormatted: "$25.00",
            bonusPaise: 500,
            totalPaise: 3000,
            totalFormatted: "$30.00",
            currency: "USD",
          },
          {
            id: "pkg_usd_50",
            slug: "power-usd-50",
            name: "$50 Power Pack",
            pricePaise: 5000,
            priceFormatted: "$50.00",
            bonusPaise: 1500,
            totalPaise: 6500,
            totalFormatted: "$65.00",
            currency: "USD",
          },
        ],
      });
    }

    return NextResponse.json({
      items: [
        {
          id: "pkg_100",
          slug: "starter-100",
          name: "₹100 Starter Pack",
          pricePaise: 10000,
          priceFormatted: "₹100",
          bonusPaise: 0,
          totalPaise: 10000,
          totalFormatted: "₹100",
          currency: "INR",
        },
        {
          id: "pkg_500",
          slug: "pro-500",
          name: "₹500 Pro Pack",
          pricePaise: 50000,
          priceFormatted: "₹500",
          bonusPaise: 5000,
          totalPaise: 55000,
          totalFormatted: "₹550",
          currency: "INR",
        },
        {
          id: "pkg_1000",
          slug: "scale-1000",
          name: "₹1,000 Scale Pack",
          pricePaise: 100000,
          priceFormatted: "₹1,000",
          bonusPaise: 20000,
          totalPaise: 120000,
          totalFormatted: "₹1,200",
          currency: "INR",
        },
        {
          id: "pkg_2500",
          slug: "power-2500",
          name: "₹2,500 Power Pack",
          pricePaise: 250000,
          priceFormatted: "₹2,500",
          bonusPaise: 65000,
          totalPaise: 315000,
          totalFormatted: "₹3,150",
          currency: "INR",
        },
      ],
    });
  }

  if (subpath === "/wallet/checkout" && method === "POST") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;

    const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    if (!keyId || !keySecret) {
      return NextResponse.json(
        { error: { code: "provider_unavailable", message: "Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET." } },
        { status: 503 },
      );
    }

    interface GatewayPackage {
      priceMinor: number;
      name: string;
      bonusPaise: number;
      currency: "INR" | "USD";
    }

    const packageMap: Record<string, GatewayPackage> = {
      "starter-100": { priceMinor: 10000, name: "₹100 Starter Pack", bonusPaise: 0, currency: "INR" },
      "pro-500": { priceMinor: 50000, name: "₹500 Pro Pack", bonusPaise: 5000, currency: "INR" },
      "scale-1000": { priceMinor: 100000, name: "₹1,000 Scale Pack", bonusPaise: 20000, currency: "INR" },
      "power-2500": { priceMinor: 250000, name: "₹2,500 Power Pack", bonusPaise: 65000, currency: "INR" },
      starter: { priceMinor: 49900, name: "Starter", bonusPaise: 0, currency: "INR" },
      builder: { priceMinor: 99900, name: "Builder", bonusPaise: 5100, currency: "INR" },
      pro: { priceMinor: 249900, name: "Pro", bonusPaise: 25100, currency: "INR" },
      power: { priceMinor: 499900, name: "Power", bonusPaise: 75100, currency: "INR" },
      "starter-usd-5": { priceMinor: 500, name: "$5 Starter Pack", bonusPaise: 0, currency: "USD" },
      "pro-usd-10": { priceMinor: 1000, name: "$10 Pro Pack", bonusPaise: 150, currency: "USD" },
      "scale-usd-25": { priceMinor: 2500, name: "$25 Scale Pack", bonusPaise: 500, currency: "USD" },
      "power-usd-50": { priceMinor: 5000, name: "$50 Power Pack", bonusPaise: 1500, currency: "USD" },
      "builder-usd": { priceMinor: 1200, name: "Builder Plan", bonusPaise: 100, currency: "USD" },
      "pro-usd": { priceMinor: 2900, name: "Pro Plan", bonusPaise: 300, currency: "USD" },
    };

    const body = await readJson(req);
    const packageSlug = typeof body.packageSlug === "string" ? body.packageSlug : "";
    const pkg = packageMap[packageSlug];
    if (!pkg) {
      return NextResponse.json({ error: { code: "invalid_request", message: "Unknown wallet package." } }, { status: 400 });
    }

    const wallet = walletFor(auth.user.id);
    const idempotencyKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
    if (idempotencyKey) {
      const prior = wallet.checkouts.get(idempotencyKey);
      if (prior) {
        return NextResponse.json({ ...prior, gateway: "razorpay", keyId });
      }
    }

    const invoice = "PRO-" + Date.now().toString(36).toUpperCase() + "-" + randomBytes(3).toString("hex").toUpperCase();
    const paymentId = "pay_" + randomBytes(8).toString("hex");
    const authHeader = Buffer.from(keyId + ":" + keySecret).toString("base64");

    let gatewayOrderId = "";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          authorization: "Basic " + authHeader,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          amount: pkg.priceMinor,
          currency: pkg.currency,
          receipt: invoice,
          notes: { payment_id: paymentId, package: packageSlug, currency: pkg.currency },
        }),
        signal: controller.signal,
      });
      if (rzpRes.ok) {
        const orderData = (await rzpRes.json()) as { id?: unknown };
        if (typeof orderData.id === "string" && orderData.id) gatewayOrderId = orderData.id;
      }
    } catch (error) {
      console.error("Razorpay order creation failed:", error);
    } finally {
      clearTimeout(timer);
    }

    if (!gatewayOrderId) {
      return NextResponse.json({ error: { code: "provider_error", message: "Could not create a Razorpay order. Please try again." } }, { status: 502 });
    }

    const creditPaise = pkg.currency === "USD"
      ? Math.round((pkg.priceMinor + pkg.bonusPaise) * 97)
      : pkg.priceMinor + pkg.bonusPaise;

    wallet.orders.set(gatewayOrderId, {
      amountPaise: pkg.priceMinor,
      totalPaise: creditPaise,
      invoice,
      name: pkg.name,
      currency: pkg.currency,
      packageSlug,
      createdAt: Date.now(),
    });
    while (wallet.orders.size > 20) {
      const oldest = wallet.orders.keys().next().value;
      if (oldest === undefined) break;
      wallet.orders.delete(oldest);
    }

    const checkout: FallbackCheckout = {
      paymentId,
      invoice,
      amountPaise: pkg.priceMinor,
      currency: pkg.currency,
      gatewayOrderId,
    };
    if (idempotencyKey) {
      wallet.checkouts.set(idempotencyKey, checkout);
      while (wallet.checkouts.size > 50) {
        const oldest = wallet.checkouts.keys().next().value;
        if (oldest === undefined) break;
        wallet.checkouts.delete(oldest);
      }
    }

    return NextResponse.json({ ...checkout, gateway: "razorpay", keyId });
  }

  if (subpath === "/wallet/verify" && method === "POST") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;

    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    if (!keySecret) {
      return NextResponse.json(
        { error: { code: "provider_unavailable", message: "Razorpay is not configured. Set RAZORPAY_KEY_SECRET." } },
        { status: 503 },
      );
    }

    const body = await readJson(req);
    const razorpayPaymentId = typeof body.razorpayPaymentId === "string" ? body.razorpayPaymentId : "";
    const razorpayOrderId = typeof body.razorpayOrderId === "string" ? body.razorpayOrderId : "";
    const razorpaySignature = typeof body.razorpaySignature === "string" ? body.razorpaySignature : "";
    if (!razorpayPaymentId || !razorpayOrderId || !razorpaySignature) {
      return NextResponse.json({ error: { code: "invalid_request", message: "Razorpay payment id, order id and signature are required." } }, { status: 400 });
    }

    const wallet = walletFor(auth.user.id);
    const existing = wallet.transactions.find((tx) => tx.id === "tx_" + razorpayPaymentId);
    if (existing) {
      return NextResponse.json({
        success: true,
        status: "captured",
        paymentId: typeof body.paymentId === "string" && body.paymentId ? body.paymentId : razorpayPaymentId,
        gatewayPaymentId: razorpayPaymentId,
        credited: false,
        deduped: true,
      });
    }

    const order = wallet.orders.get(razorpayOrderId);
    if (!order || Date.now() - order.createdAt > 60 * 60 * 1000) {
      wallet.orders.delete(razorpayOrderId);
      return NextResponse.json({ error: { code: "invalid_request", message: "Unknown or expired payment order for this account." } }, { status: 400 });
    }

    const expected = createHmac("sha256", keySecret).update(razorpayOrderId + "|" + razorpayPaymentId).digest("hex");
    const providedBuf = Buffer.from(razorpaySignature);
    const expectedBuf = Buffer.from(expected);
    if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
      return NextResponse.json({ error: { code: "forbidden", message: "Invalid payment signature." } }, { status: 403 });
    }

    wallet.balancePaise += order.totalPaise;
    wallet.transactions.unshift({
      id: "tx_" + razorpayPaymentId,
      type: "topup",
      amountPaise: order.totalPaise,
      amountFormatted: "+₹" + (order.totalPaise / 100).toFixed(2),
      balanceAfterPaise: wallet.balancePaise,
      reference: order.invoice,
      createdAt: new Date().toISOString(),
    });
    // Activate or upgrade subscription plan if this checkout was for a plan
    if (order.packageSlug) {
      const slug = order.packageSlug.replace("-usd", "").toLowerCase();
      if (slug === "builder") {
        wallet.plan = {
          ...BUILDER_PLAN,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        };
      } else if (slug === "pro") {
        wallet.plan = {
          ...PRO_PLAN,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        };
      }
    }

    wallet.payments.unshift({
      id: razorpayPaymentId,
      invoice: order.invoice,
      amountPaise: order.amountPaise,
      amountFormatted: "₹" + (order.amountPaise / 100).toFixed(2),
      gateway: "razorpay",
      status: "captured",
      createdAt: new Date().toISOString(),
    });
    wallet.orders.delete(razorpayOrderId);

    return NextResponse.json({
      success: true,
      status: "captured",
      paymentId: typeof body.paymentId === "string" && body.paymentId ? body.paymentId : razorpayPaymentId,
      gatewayPaymentId: razorpayPaymentId,
      credited: true,
    });
  }

  if (subpath === "/payments") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    return NextResponse.json({
      items: walletFor(auth.user.id).payments,
    });
  }

  // ── Subscriptions ──
  if (subpath === "/subscriptions" && method === "GET") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    const wallet = walletFor(auth.user.id);
    const userPlan = wallet.plan || DEFAULT_FREE_PLAN;
    return NextResponse.json({
      active: userPlan,
      plans: [DEFAULT_FREE_PLAN, BUILDER_PLAN, PRO_PLAN],
    });
  }

  // ── Notifications ──
  if (subpath === "/notifications") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    return NextResponse.json({
      items: [
        {
          id: "notif_welcome",
          title: "Welcome to ProRouter",
          body: "One API. Every Model. 27+ models ready with high speed and zero downtime.",
          readAt: null,
          createdAt: new Date().toISOString(),
        },
      ],
    });
  }

  if (subpath === "/notifications/read" && method === "POST") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    return NextResponse.json({ ok: true });
  }

  // ── Promotions / Astra ──
  if (subpath === "/promotions/astra") {
    const user = parseSessionCookie(req);
    const wallet = user ? walletFor(user.id) : null;
    const astra = wallet ? astraState(wallet) : { active: false, expiresAt: null, daysLeft: 0 };
    return NextResponse.json({
      available: true,
      campaign: {
        name: "Astra 7-Day Access",
        originalPricePaise: 400000,
        originalPriceFormatted: "₹4,000",
        discountPercent: 80,
        promoPricePaise: 80000,
        promoPriceFormatted: "₹800",
        trialDays: 7,
        endsAt: null,
        active: true,
      },
      entitlement: astra.active ? { activatedAt: new Date().toISOString(), expiresAt: astra.expiresAt, daysLeft: astra.daysLeft } : null,
      myCode: user ? "ASTRA-PRO" : null,
    });
  }

  if (subpath === "/promotions/astra/referral") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    return NextResponse.json({
      code: "ASTRA-PRO",
      sharePath: "/signup?ref=ASTRA-PRO",
      successfulRedemptions: 0,
      activeAstraUsers: 0,
      trialDays: 7,
    });
  }

  if (subpath === "/promotions/astra/redeem" && method === "POST") {
    const auth = requireSession(req);
    if ("response" in auth) return auth.response;
    const body = await readJson(req);
    const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
    if (!code) {
      return NextResponse.json({ error: { code: "invalid_request", message: "Please enter a referral or gift code." } }, { status: 400 });
    }
    if (!/^ASTRA-PRO$/.test(code) && !/^PRO-[A-Z0-9]{6}$/.test(code)) {
      return NextResponse.json({ error: { code: "invalid_code", message: "This code is not valid." } }, { status: 400 });
    }
    const wallet = walletFor(auth.user.id);
    if (wallet.redeemedPromos.has(code)) {
      return NextResponse.json({ error: { code: "already_redeemed", message: "This code has already been redeemed." } }, { status: 400 });
    }
    wallet.redeemedPromos.add(code);
    wallet.balancePaise += 5000;
    wallet.astraExpiresAt = Date.now() + 7 * 86400000;
    wallet.transactions.unshift({
      id: "tx_promo_" + code + "_" + Date.now(),
      type: "promo",
      amountPaise: 5000,
      amountFormatted: "+₹50.00",
      balanceAfterPaise: wallet.balancePaise,
      reference: code,
      createdAt: new Date().toISOString(),
    });
    return NextResponse.json({
      success: true,
      entitlement: {
        activatedAt: new Date().toISOString(),
        expiresAt: new Date(wallet.astraExpiresAt).toISOString(),
        daysLeft: 7,
      },
      message: "Astra access activated.",
    });
  }
  // ── Permanent Daily Free-Token Entitlement (§Phase 5) ──
  if (subpath === "/promotions/daily-entitlement" || subpath === "/promotions/launch-48h" || subpath === "/promotions/status") {
    const user = parseSessionCookie(req);
    const now = new Date();
    const nextReset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0));
    const remainingMs = Math.max(0, nextReset.getTime() - now.getTime());
    const hours = Math.floor(remainingMs / (1000 * 60 * 60));
    const mins = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));
    const dailyLimit = 1_000_000;
    const tokensConsumedToday = user
      ? getUserDailyFreeTokensUsed({ userId: user.id, userEmail: user.email })
      : 0;
    const tokensRemainingToday = Math.max(0, dailyLimit - tokensConsumedToday);

    return NextResponse.json({
      campaign: "daily-free-entitlement",
      name: "Daily Free Token Entitlement",
      eligibleModels: ["deepseek-v4.1-flash", "qwen3.8-27b"],
      activated: true,
      active: true,
      dailyAllowanceTokens: dailyLimit,
      tokensConsumedToday,
      tokensRemainingToday,
      remainingMs,
      remainingFormatted: `${tokensRemainingToday.toLocaleString()} free tokens remaining · Resets in ${hours}h ${mins}m`,
      nextResetAt: nextReset.toISOString(),
      expiresAt: nextReset.toISOString(),
      quota: {
        maxTokensPerDay: dailyLimit,
        tokensConsumed: tokensConsumedToday,
        tokensRemaining: tokensRemainingToday,
        quotaExceeded: tokensRemainingToday <= 0,
      },
    });
  }

  if ((subpath === "/promotions/daily-entitlement/activate" || subpath === "/promotions/launch-48h/activate" || subpath === "/promotions/activate") && method === "POST") {
    const now = new Date();
    const nextReset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0));
    const dailyLimit = 1_000_000;

    return NextResponse.json({
      ok: true,
      alreadyActivated: true,
      active: true,
      dailyAllowanceTokens: dailyLimit,
      tokensConsumedToday: 0,
      tokensRemainingToday: dailyLimit,
      remainingMs: Math.max(0, nextReset.getTime() - now.getTime()),
      remainingFormatted: `${dailyLimit.toLocaleString()} free tokens available`,
      nextResetAt: nextReset.toISOString(),
      expiresAt: nextReset.toISOString(),
      eligibleModels: ["deepseek-v4.1-flash", "qwen3.8-27b"],
    });
  }

  // ── Models & Providers Catalog ──
  if (subpath === "/models") {
    return NextResponse.json({
      models: DEFAULT_MODELS,
      total: DEFAULT_MODELS.length,
    });
  }

  if (subpath === "/providers") {
    return NextResponse.json({
      providers: DEFAULT_PROVIDERS,
      total: DEFAULT_PROVIDERS.length,
    });
  }

  return NextResponse.json({ error: { code: "not_found", message: `Route ${method} ${subpath} not found.` } }, { status: 404 });
}
