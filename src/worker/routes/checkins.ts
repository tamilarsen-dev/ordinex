import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { checkinInput } from "../../shared/api";
import { ulid } from "../../shared/ulid";
import { getDb } from "../db/client";
import { checkins, routines } from "../db/schema";
import type { Deps } from "../deps";
import { requireDay } from "../domain/day";
import { activeOn, localDayOf } from "../domain/derived";
import type { AppEnv } from "../env";
import { snake } from "../json";
import { validate } from "../validate";

export function checkinRoutes(deps: Deps) {
  return new Hono<AppEnv>().put("/", validate("json", checkinInput), async (c) => {
    const day = await requireDay(c, deps);
    if (day instanceof Response) return day;
    const input = c.req.valid("json");
    const date = input.date ?? day.today;
    if (date > day.today) return c.json({ error: "future_date" }, 422);

    const db = getDb(c.env);
    const [routine] = await db.select().from(routines).where(eq(routines.id, input.routine_id)).limit(1);
    if (!routine) return c.json({ error: "unknown_routine" }, 422);
    // The routine must have been active on that date, not merely now (a late notification tap still counts).
    if (!activeOn(routine, date, day.settings)) {
      const archived = routine.archivedAt !== null && localDayOf(routine.archivedAt, day.settings) <= date;
      return c.json({ error: archived ? "archived_routine" : "routine_not_started" }, 422);
    }

    // Idempotent upsert on UNIQUE(date, routine_id): a retried or changed tap updates the same row.
    const now = deps.now().toISOString();
    const [row] = await db
      .insert(checkins)
      .values({ id: ulid(), date, routineId: routine.id, value: input.value, source: input.source, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: [checkins.date, checkins.routineId],
        set: { value: input.value, source: input.source, updatedAt: now },
      })
      .returning();
    return c.json(snake(row!));
  });
}
