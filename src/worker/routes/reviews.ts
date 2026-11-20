import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { dateParam, reviewInput } from "../../shared/api";
import { isScheduled } from "../../shared/time";
import { ulid } from "../../shared/ulid";
import { getDb } from "../db/client";
import { checkins, dailyReviews, routines, sessions } from "../db/schema";
import type { Deps } from "../deps";
import { requireDay } from "../domain/day";
import { activeOn } from "../domain/derived";
import type { AppEnv } from "../env";
import { snake } from "../json";
import { validate } from "../validate";

export function reviewRoutes(deps: Deps) {
  return new Hono<AppEnv>().put("/:date", validate("param", dateParam), validate("json", reviewInput), async (c) => {
    const day = await requireDay(c, deps);
    if (day instanceof Response) return day;
    const { date } = c.req.valid("param");
    if (date > day.today) return c.json({ error: "future_date" }, 422);
    const input = c.req.valid("json");
    const db = getDb(c.env);

    const done = [...new Set(input.sessions_done)];
    if (done.length) {
      const found = await db.select({ id: sessions.id }).from(sessions).where(inArray(sessions.id, done));
      if (found.length !== done.length) return c.json({ error: "unknown_session" }, 422);
    }

    // D11: routines in finished sessions get a check-in from the review. App and notification
    // check-ins are never touched; check-ins the review wrote earlier follow the latest save.
    const value = input.mode === "minimum" ? "minimum" : "full";
    const wanted = new Set(
      input.mode === "off" || !done.length
        ? []
        : (await db.select().from(routines).where(inArray(routines.sessionId, done)))
            .filter((r) => isScheduled(r.days, date) && activeOn(r, date, day.settings))
            .map((r) => r.id),
    );
    const existing = new Map(
      (await db.select().from(checkins).where(eq(checkins.date, date))).map((ci) => [ci.routineId, ci]),
    );
    const toInsert = [...wanted].filter((id) => !existing.has(id));
    const toUpdate = [...existing.values()]
      .filter((ci) => ci.source === "review" && wanted.has(ci.routineId) && ci.value !== value)
      .map((ci) => ci.id);
    const toDelete = [...existing.values()]
      .filter((ci) => ci.source === "review" && !wanted.has(ci.routineId))
      .map((ci) => ci.id);

    const now = deps.now().toISOString();
    const fields = {
      mode: input.mode,
      sessionsDone: done,
      tomorrowTarget: input.tomorrow_target ?? null,
      note: input.note ?? null,
      updatedAt: now,
    };
    const reviewWrite = db
      .insert(dailyReviews)
      .values({ id: ulid(), date, ...fields, createdAt: now })
      .onConflictDoUpdate({ target: dailyReviews.date, set: fields })
      .returning();
    const checkinWrites = [
      ...toInsert.map((routineId) =>
        db
          .insert(checkins)
          .values({ id: ulid(), date, routineId, value, source: "review" as const, createdAt: now, updatedAt: now })
          .onConflictDoNothing(),
      ),
      ...toUpdate.map((id) => db.update(checkins).set({ value, updatedAt: now }).where(eq(checkins.id, id))),
      ...toDelete.map((id) => db.delete(checkins).where(eq(checkins.id, id))),
    ];
    // One batch: the review and its check-ins land together or not at all.
    const [reviewRows] = await db.batch([reviewWrite, ...checkinWrites]);
    return c.json({ review: snake(reviewRows[0]!), checkins_written: toInsert.length + toUpdate.length });
  });
}
