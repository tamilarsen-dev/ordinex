import { eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { offInput } from "../../shared/api";
import { addDays } from "../../shared/time";
import { ulid } from "../../shared/ulid";
import { getDb } from "../db/client";
import { offPeriods } from "../db/schema";
import type { Deps } from "../deps";
import { requireDay } from "../domain/day";
import type { AppEnv } from "../env";
import { snake } from "../json";
import { validate } from "../validate";

/** Off mode (SPEC §2.1 #7, D7): one open period at a time, inclusive dates. */
export function offRoutes(deps: Deps) {
  return new Hono<AppEnv>()
    .get("/", async (c) => {
      // D20: Settings shows the Off mode toggle from the open period, not from /today.is_off
      // (an evening review in mode "off" also makes a day off, but is not Off mode).
      const [open] = await getDb(c.env).select().from(offPeriods).where(isNull(offPeriods.endDate)).limit(1);
      return c.json({ period: open ? snake(open) : null });
    })

    .post("/", validate("json", offInput), async (c) => {
      const day = await requireDay(c, deps);
      if (day instanceof Response) return day;
      const db = getDb(c.env);
      const [open] = await db.select().from(offPeriods).where(isNull(offPeriods.endDate)).limit(1);
      if (open) return c.json(snake(open), 200);
      const now = deps.now().toISOString();
      const [row] = await db
        .insert(offPeriods)
        .values({
          id: ulid(),
          startDate: day.today,
          endDate: null,
          reason: c.req.valid("json").reason ?? null,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return c.json(snake(row!), 201);
    })

    .delete("/", async (c) => {
      const day = await requireDay(c, deps);
      if (day instanceof Response) return day;
      const db = getDb(c.env);
      const [open] = await db.select().from(offPeriods).where(isNull(offPeriods.endDate)).limit(1);
      if (open) {
        if (open.startDate >= day.today) {
          // Started today: drop it, so today counts as a normal day again.
          await db.delete(offPeriods).where(eq(offPeriods.id, open.id));
        } else {
          await db
            .update(offPeriods)
            .set({ endDate: addDays(day.today, -1), updatedAt: deps.now().toISOString() })
            .where(eq(offPeriods.id, open.id));
        }
      }
      return c.body(null, 204);
    });
}
