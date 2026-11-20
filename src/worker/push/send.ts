import { eq } from "drizzle-orm";
import type { PushPayload } from "../../shared/push";
import type { Db } from "../db/client";
import { pushSubscriptions } from "../db/schema";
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

export type FanoutResult = { sent: number; removed: number; failed: number };

/**
 * Sends one payload to every stored subscription. A 404/410 means the browser dropped the
 * subscription, so the row is deleted; a success stamps `last_ok_at`.
 */
export async function sendToAll(
  db: Db,
  payload: PushPayload,
  env: VapidEnv,
  fetchFn: typeof fetch = fetch,
  now: () => Date = () => new Date(),
): Promise<FanoutResult> {
  const subs = await db.select().from(pushSubscriptions);
  const counts: FanoutResult = { sent: 0, removed: 0, failed: 0 };
  await Promise.all(
    subs.map(async (sub) => {
      try {
        const res = await sendPush(sub, payload, env, fetchFn);
        if (res.ok) {
          counts.sent++;
          await db.update(pushSubscriptions).set({ lastOkAt: now().toISOString() }).where(eq(pushSubscriptions.id, sub.id));
        } else if (res.status === 404 || res.status === 410) {
          counts.removed++;
          await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
        } else {
          counts.failed++;
          console.warn("push failed", { status: res.status, subscription: sub.id });
        }
      } catch (err) {
        counts.failed++;
        console.error("push error", { subscription: sub.id, err: String(err) });
      }
    }),
  );
  return counts;
}
