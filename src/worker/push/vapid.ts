import { importJWK, SignJWT } from "jose";
import type { Bindings } from "../env";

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
  return `vapid t=${token}, k=${env.VAPID_PUBLIC_KEY}`;
}
