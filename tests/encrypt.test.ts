import { describe, expect, it } from "vitest";
import { base64urlDecode, base64urlEncode } from "../src/shared/base64url";
import { encryptPayload } from "../src/worker/push/encrypt";

// RFC 8291 §5 "Push Message Encryption Example".
const RFC = {
  plaintext: "When I grow up, I want to be a watermelon",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  receiverPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  senderPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  senderPublic: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  body:
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml" +
    "mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT" +
    "pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

async function rfcSenderKeys(): Promise<CryptoKeyPair> {
  const pub = base64urlDecode(RFC.senderPublic);
  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: base64urlEncode(pub.slice(1, 33)),
    y: base64urlEncode(pub.slice(33, 65)),
    d: RFC.senderPrivate,
  };
  const privateKey = await crypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const publicKey = await crypto.subtle.importKey("raw", pub, { name: "ECDH", namedCurve: "P-256" }, true, []);
  return { privateKey, publicKey };
}

describe("encryptPayload (RFC 8291 aes128gcm)", () => {
  it("reproduces the RFC 8291 example byte for byte", async () => {
    const body = await encryptPayload(
      new TextEncoder().encode(RFC.plaintext),
      { p256dh: RFC.receiverPublic, auth: RFC.auth },
      { senderKeys: await rfcSenderKeys(), salt: base64urlDecode(RFC.salt) },
    );
    expect(base64urlEncode(body)).toBe(RFC.body);
  });

  it("uses a fresh salt and sender key per message", async () => {
    const ua = { p256dh: RFC.receiverPublic, auth: RFC.auth };
    const a = await encryptPayload(new TextEncoder().encode("x"), ua);
    const b = await encryptPayload(new TextEncoder().encode("x"), ua);
    expect(base64urlEncode(a.slice(0, 16))).not.toBe(base64urlEncode(b.slice(0, 16)));
    expect(base64urlEncode(a.slice(21, 86))).not.toBe(base64urlEncode(b.slice(21, 86)));
  });

  it("rejects payloads larger than one 4096-byte record", async () => {
    const ua = { p256dh: RFC.receiverPublic, auth: RFC.auth };
    await expect(encryptPayload(new Uint8Array(4096), ua)).rejects.toThrow(/too large/);
  });
});
