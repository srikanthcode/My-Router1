import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { env } from "./env.js";

const HKDF_SALT = Buffer.from("prorouter:credentials:v1", "utf8");
const HKDF_INFO = Buffer.from("aes-256-gcm:provider-credentials", "utf8");

/** SHA-256 hash for API keys and session tokens (raw values are never stored). */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/** Generate a new API key: pro_sk_live_<24 bytes base64url>. */
export function generateApiKey(): { key: string; prefix: string; hash: string } {
  const raw = randomBytes(24).toString("base64url");
  const key = `pro_sk_live_${raw}`;
  const prefix = key.slice(0, 16);
  return { key, prefix, hash: hashToken(key) };
}

/** Generate an opaque session token; only its hash is persisted. */
export function generateSessionToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

function getSecretMaterial(): string {
  if (!env.encryptionKey && (env.isProd || Boolean(env.databaseUrl))) {
    throw new Error("ENCRYPTION_KEY must be set in production or when DATABASE_URL is configured");
  }
  return env.encryptionKey || env.authSecret;
}

function getKey(): Buffer {
  // Derive a 32-byte AES-256-GCM key using HKDF-SHA256 with domain-separated salt & info.
  return Buffer.from(hkdfSync("sha256", Buffer.from(getSecretMaterial(), "utf8"), HKDF_SALT, HKDF_INFO, 32));
}

function getLegacyKey(): Buffer {
  // Legacy unsalted SHA-256 key derivation retained strictly for decrypting pre-HKDF rows.
  return createHash("sha256").update(getSecretMaterial()).digest();
}

function decryptWithKey(key: Buffer, ciphertext: string, iv: string, authTag: string): string {
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(authTag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64")), decipher.final()]).toString("utf8");
}

/**
 * Encrypt provider credentials at rest with AES-256-GCM (§42).
 * Returns base64 ciphertext/iv/authTag.
 */
export function encryptSecret(plain: string): { ciphertext: string; iv: string; authTag: string } {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return {
    ciphertext: enc.toString("base64"),
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptSecret(ciphertext: string, iv: string, authTag: string): string {
  try {
    return decryptWithKey(getKey(), ciphertext, iv, authTag);
  } catch (hkdfErr) {
    try {
      return decryptWithKey(getLegacyKey(), ciphertext, iv, authTag);
    } catch {
      throw hkdfErr;
    }
  }
}

/** URL-safe random code, e.g. A7K9X2. */
export function randomCode(length = 6): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const limit = Math.floor(256 / alphabet.length) * alphabet.length;
  let out = "";
  while (out.length < length) {
    for (const byte of randomBytes(length * 2)) {
      if (byte >= limit) continue;
      out += alphabet[byte % alphabet.length];
      if (out.length === length) break;
    }
  }
  return out;
}

/**
 * Canonical deterministic User ID generation for any account identifier (e.g. email or external sub).
 * Uses SHA-256 (96-bit / 24 hex chars) to avoid 32-bit birthday collisions while preserving the `usr_pr_` prefix.
 */
export function generateDeterministicUserId(identifier: string): string {
  const clean = (identifier || "").trim().toLowerCase();
  const hex = createHash("sha256").update(`prorouter:user-id:${clean}`).digest("hex").slice(0, 24);
  return `usr_pr_${hex}`;
}

/**
 * Canonical deterministic Account Number generation for real-time customer support,
 * billing, account segregation, and diagnostic isolation.
 * Always returns an institutional 8-digit formatted number (e.g. PR-ACC-8924-1049) backed by SHA-256.
 */
export function generateDeterministicAccountNumber(identifier: string): string {
  const clean = (identifier || "").trim().toLowerCase();
  const digest = createHash("sha256").update(`prorouter:account-number:${clean}`).digest();
  const part1 = ((digest.readUInt32BE(0) % 9000) + 1000).toString();
  const part2 = ((digest.readUInt32BE(4) % 9000) + 1000).toString();
  return `PR-ACC-${part1}-${part2}`;
}
