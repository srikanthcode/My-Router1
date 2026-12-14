import { randomBytes } from "node:crypto";

/**
 * Generate a collision-resistant, wire-format-compatible identifier.
 *
 * Client-visible IDs must never be derived from Date.now() or Math.random():
 * parallel tool calls emitted in the same millisecond can otherwise collide,
 * and retries can reuse an ID that a client has already seen.
 */
export function generateId(prefix: string, bytes = 12): string {
  const normalized = prefix.endsWith("_") ? prefix : `${prefix}_`;
  return `${normalized}${randomBytes(bytes).toString("hex")}`;
}
