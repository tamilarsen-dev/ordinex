import { decodeJwt, importJWK, jwtVerify } from "jose";
import { describe, expect, it } from "vitest";
import { vapidAuthorization } from "../src/worker/push/vapid";
import { makeVapidKeys } from "./helpers/push-keys";

describe("vapidAuthorization (RFC 8292)", () => {
  it("signs an ES256 JWT for the push service origin", async () => {
    const keys = await makeVapidKeys();
    const now = 1_800_000_000;
    const header = await vapidAuthorization(
      "https://fcm.googleapis.com/fcm/send/abc",
      { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: "mailto:a@example.com" },
      now,
    );
    const match = /^vapid t=(?<t>[\w-]+\.[\w-]+\.[\w-]+), k=(?<k>[\w-]+)$/.exec(header);
    expect(match?.groups?.k).toBe(keys.publicKey);

    const token = match!.groups!.t!;
    const { kty, crv, x, y } = JSON.parse(keys.privateKey) as JsonWebKey;
    const publicJwk = { kty, crv, x, y };
    const { payload, protectedHeader } = await jwtVerify(token, await importJWK(publicJwk, "ES256"), {
      currentDate: new Date(now * 1000),
    });
    expect(protectedHeader.alg).toBe("ES256");
    expect(payload.aud).toBe("https://fcm.googleapis.com");
    expect(payload.sub).toBe("mailto:a@example.com");
    expect(decodeJwt(token).exp).toBe(now + 12 * 3600);
  });
});
