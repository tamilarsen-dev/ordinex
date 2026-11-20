import { zValidator } from "@hono/zod-validator";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { pushPayload, subscriptionInput, unsubscribeInput, type PushPayload } from "../../shared/push";
import { ulid } from "../../shared/ulid";
import { getDb } from "../db/client";
import { pushTestInput } from "../../shared/api";
import { pushSubscriptions, routines, type RoutineRow } from "../db/schema";
import { requireDay } from "../domain/day";
import type { Deps } from "../deps";
import type { AppEnv } from "../env";
import { sendPush } from "../push/send";
import { readVapidPublicKey } from "../push/vapid";

export const TEST_PAYLOAD: PushPayload = pushPayload.parse({
  title: "ORDINEX test",
  body: "Notifications work on this device.",
  tag: "test",
  actions: [{ action: "open", title: "Open" }],
});

/** A routine-style push (SPEC §6.1 `routine`) used by the test button until the S4 dispatcher exists. */
export function routineTestPayload(
  routine: Pick<RoutineRow, "id" | "name" | "afterWhat" | "minimumVersion">,
  date: string,
): PushPayload {
  const cue = routine.afterWhat ? `${routine.afterWhat}. ` : "";
  return pushPayload.parse({
    title: routine.name,
    body: `${cue}Minimum: ${routine.minimumVersion}.`,
    tag: `routine-${routine.id}`,
    actions: [
      { action: "full", title: "Full" },
      { action: "minimum", title: "Minimum" },
    ],
    checkin: { routine_id: routine.id, date },
  });
}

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

    .get("/subscriptions", async (c) => {
      // Keys stay on the server; the endpoint lets the app recognise its own device.
      const rows = await getDb(c.env)
        .select({
          id: pushSubscriptions.id,
          endpoint: pushSubscriptions.endpoint,
          device_label: pushSubscriptions.deviceLabel,
          last_ok_at: pushSubscriptions.lastOkAt,
          created_at: pushSubscriptions.createdAt,
        })
        .from(pushSubscriptions)
        .orderBy(pushSubscriptions.createdAt);
      return c.json(rows);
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
      // The body is optional, so it is parsed by hand instead of with the json validator.
      const raw = await c.req.text();
      let parsedBody: unknown;
      try {
        parsedBody = raw.trim() ? JSON.parse(raw) : {};
      } catch {
        return c.json({ error: "invalid_request" }, 400);
      }
      const input = pushTestInput.safeParse(parsedBody);
      if (!input.success) return c.json({ error: "invalid_request", issues: input.error.issues }, 400);

      let payload = TEST_PAYLOAD;
      if (input.data.routine_id) {
        const day = await requireDay(c, deps);
        if (day instanceof Response) return day;
        const [routine] = await db.select().from(routines).where(eq(routines.id, input.data.routine_id)).limit(1);
        if (!routine || routine.archivedAt) return c.json({ error: "unknown_routine" }, 422);
        payload = routineTestPayload(routine, day.today);
      }

      const subs = await db.select().from(pushSubscriptions);
      const counts = { sent: 0, removed: 0, failed: 0 };

      await Promise.all(
        subs.map(async (sub) => {
          try {
            const res = await sendPush(sub, payload, c.env, deps.fetchFn);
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
