import { base64urlEncode } from "./base64url.ts";

/** New VAPID key pair: public = raw P-256 point (base64url), private = JWK JSON string. */
export async function generateVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const publicRaw = (await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer;
  const { kty, crv, x, y, d } = (await crypto.subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey;
  return { publicKey: base64urlEncode(publicRaw), privateKey: JSON.stringify({ kty, crv, x, y, d }) };
}
