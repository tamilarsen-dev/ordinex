import type { PushPayload } from "../../shared/push";
import type { Bindings } from "../env";
import { encryptPayload } from "./encrypt";
import { vapidAuthorization } from "./vapid";

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushResult = { ok: boolean; status: number };
type VapidEnv = Pick<Bindings, "VAPID_PUBLIC_KEY" | "VAPID_PRIVATE_KEY" | "VAPID_SUBJECT">;

/** Encrypts (aes128gcm) and sends one Web Push message signed with VAPID. */
export async function sendPush(
  target: PushTarget,
  payload: PushPayload,
  env: VapidEnv,
  fetchFn: typeof fetch = fetch,
): Promise<PushResult> {
  const body = await encryptPayload(new TextEncoder().encode(JSON.stringify(payload)), target);
  const res = await fetchFn(target.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidAuthorization(target.endpoint, env),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "3600",
      Urgency: "high",
    },
    body,
  });
  return { ok: res.ok, status: res.status };
}
