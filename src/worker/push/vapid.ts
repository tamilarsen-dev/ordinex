import { importJWK, SignJWT } from "jose";
import { base64urlDecode } from "../../shared/base64url";
import type { Bindings } from "../env";

/**
 * Returns the VAPID public key (trimmed) if it is an uncompressed P-256 point in base64url
 * (65 bytes starting with 0x04), otherwise null. Catches common paste mistakes in the secret.
 */
export function readVapidPublicKey(raw: string | undefined): string | null {
  const key = (raw ?? "").trim();
  if (!/^[A-Za-z0-9_-]+$/.test(key)) return null;
  const bytes = base64urlDecode(key);
  return bytes.length === 65 && bytes[0] === 0x04 ? key : null;
}

type VapidEnv = Pick<Bindings, "VAPID_PUBLIC_KEY" | "VAPID_PRIVATE_KEY" | "VAPID_SUBJECT">;

const JWT_LIFETIME_S = 12 * 3600; // RFC 8292 allows up to 24 h.

/**
 * `Authorization` header value for a push service request (RFC 8292).
 * VAPID_PRIVATE_KEY is the P-256 private key as a JWK JSON string; VAPID_PUBLIC_KEY is its raw public key, base64url.
 */
export async function vapidAuthorization(
  endpoint: string,
  env: VapidEnv,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<string> {
  const key = await importJWK(JSON.parse(env.VAPID_PRIVATE_KEY) as JsonWebKey, "ES256");
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", typ: "JWT" })
    .setAudience(new URL(endpoint).origin)
    .setSubject(env.VAPID_SUBJECT)
    .setExpirationTime(nowSeconds + JWT_LIFETIME_S)
    .sign(key);
  return `vapid t=${token}, k=${env.VAPID_PUBLIC_KEY.trim()}`;
}
