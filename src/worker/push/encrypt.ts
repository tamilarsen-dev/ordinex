import { base64urlDecode } from "../../shared/base64url";

/** One record of 4096 bytes is plenty for a notification and keeps us to a single aes128gcm record. */
const RECORD_SIZE = 4096;
const TAG_LENGTH = 16;
const enc = new TextEncoder();
/** UTF-8 bytes typed as backed by an ArrayBuffer (what WebCrypto wants). */
const utf8 = (text: string) => new Uint8Array(enc.encode(text));

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

async function hkdf(salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8);
  return new Uint8Array(bits);
}

export type EncryptOptions = {
  /** Test seam: fixed ECDH key pair instead of a fresh one per message. */
  senderKeys?: CryptoKeyPair;
  /** Test seam: fixed 16-byte salt instead of a random one. */
  salt?: Uint8Array<ArrayBuffer>;
};

/**
 * Encrypts a push message body per RFC 8291 (Message Encryption for Web Push)
 * using the aes128gcm content coding of RFC 8188, as a single record.
 */
export async function encryptPayload(
  plaintext: Uint8Array,
  ua: { p256dh: string; auth: string },
  opts: EncryptOptions = {},
): Promise<Uint8Array<ArrayBuffer>> {
  // One record holds plaintext + 1 delimiter byte + 16-byte tag.
  if (plaintext.length + 1 + TAG_LENGTH > RECORD_SIZE) throw new Error("Push payload too large");

  const uaPublic = base64urlDecode(ua.p256dh);
  const authSecret = base64urlDecode(ua.auth);
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const sender =
    opts.senderKeys ??
    ((await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair);

  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const asPublic = new Uint8Array((await crypto.subtle.exportKey("raw", sender.publicKey)) as ArrayBuffer);
  const ecdhSecret = new Uint8Array(
    // workerd's generated types spell the member `$public`; the runtime takes the standard `public`.
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: uaKey } as unknown as SubtleCryptoDeriveKeyAlgorithm,
      sender.privateKey,
      256,
    ),
  );

  // RFC 8291 §3.4: IKM = HKDF(auth_secret, ecdh_secret, "WebPush: info" 0x00 ua_public as_public, 32)
  const keyInfo = concat(utf8("WebPush: info\0"), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);

  // RFC 8188 §2.2 / §2.3
  const cek = await hkdf(salt, ikm, utf8("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, utf8("Content-Encoding: nonce\0"), 12);

  // Last (and only) record: plaintext followed by the 0x02 padding delimiter.
  const record = concat(plaintext, new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, record));

  // Header: salt(16) | rs(4, big-endian) | idlen(1) | keyid(as_public, 65)
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, RECORD_SIZE);
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, ciphertext);
}
