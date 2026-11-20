import { zValidator } from "@hono/zod-validator";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { pushPayload, subscriptionInput, unsubscribeInput, type PushPayload } from "../../shared/push";
import { ulid } from "../../shared/ulid";
import { getDb } from "../db/client";
import { pushSubscriptions } from "../db/schema";
import type { Deps } from "../deps";
import type { AppEnv } from "../env";
import { sendPush } from "../push/send";
import { readVapidPublicKey } from "../push/vapid";

const TEST_PAYLOAD: PushPayload = pushPayload.parse({
  title: "ORDINEX test",
  body: "Tap Full to write a row to D1.",
  tag: "spike",
  actions: [
    { action: "full", title: "Full" },
    { action: "minimum", title: "Minimum" },
  ],
});

export function pushRoutes(deps: Deps) {
  return new Hono<AppEnv>()
    .get("/vapid-public-key", (c) => {
      const key = readVapidPublicKey(c.env.VAPID_PUBLIC_KEY);
      if (!key) {
        return c.json(
          {
            error:
              "VAPID_PUBLIC_KEY is not a valid key. Run `npm run vapid:generate` and set both VAPID secrets again.",
          },
          500,
        );
      }
      return c.json({ key });
    })

    .post("/subscriptions", zValidator("json", subscriptionInput), async (c) => {
      const input = c.req.valid("json");
      const now = new Date().toISOString();
      const [row] = await getDb(c.env)
        .insert(pushSubscriptions)
        .values({
          id: ulid(),
          endpoint: input.endpoint,
          p256dh: input.keys.p256dh,
          auth: input.keys.auth,
          deviceLabel: input.device_label,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: pushSubscriptions.endpoint,
          set: { p256dh: input.keys.p256dh, auth: input.keys.auth, deviceLabel: input.device_label, updatedAt: now },
        })
        .returning({ id: pushSubscriptions.id });
      return c.json({ id: row?.id }, 201);
    })

    .delete("/subscriptions", zValidator("json", unsubscribeInput), async (c) => {
      const { endpoint } = c.req.valid("json");
      await getDb(c.env).delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
      return c.body(null, 204);
    })

    .post("/test", async (c) => {
      const db = getDb(c.env);
      const subs = await db.select().from(pushSubscriptions);
      const counts = { sent: 0, removed: 0, failed: 0 };

      await Promise.all(
        subs.map(async (sub) => {
          try {
            const res = await sendPush(sub, TEST_PAYLOAD, c.env, deps.fetchFn);
            if (res.ok) {
              counts.sent++;
              await db
                .update(pushSubscriptions)
                .set({ lastOkAt: new Date().toISOString() })
                .where(eq(pushSubscriptions.id, sub.id));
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
      return c.json(counts);
    });
}
