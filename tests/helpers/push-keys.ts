import { base64urlEncode } from "../../src/shared/base64url";
export { generateVapidKeys as makeVapidKeys } from "../../src/shared/vapid-keys";

/** Keys a browser would put in a PushSubscription. */
export async function makeSubscriptionKeys() {
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ])) as CryptoKeyPair;
  const p256dh = base64urlEncode((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  const auth = base64urlEncode(crypto.getRandomValues(new Uint8Array(16)));
  return { p256dh, auth };
}
