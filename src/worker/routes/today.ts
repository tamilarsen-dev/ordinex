import { eq, inArray, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { addDays, isCheckinOpen, isScheduled, weekdayIndex } from "../../shared/time";
import { getDb } from "../db/client";
import { checkins, dailyReviews, routines, sessions } from "../db/schema";
import type { Deps } from "../deps";
import { requireDay } from "../domain/day";
import { activeOn, minimumText, missedYesterday, orderRoutines } from "../domain/derived";
import { offDates } from "../domain/off";
import { loadActivePlan } from "../domain/plan";
import type { AppEnv } from "../env";
import { snake } from "../json";

/** Everything the Today screen needs in one call (SPEC §5, §7). */
export function todayRoutes(deps: Deps) {
  return new Hono<AppEnv>().get("/", async (c) => {
    const day = await requireDay(c, deps);
    if (day instanceof Response) return day;
    const { settings: s, today, time } = day;
    const db = getDb(c.env);
    const yesterday = addDays(today, -1);

    const [sessionList, active, reviews, off, plan, missed] = await Promise.all([
      db.select().from(sessions),
      db.select().from(routines).where(isNull(routines.archivedAt)),
      db.select().from(dailyReviews).where(inArray(dailyReviews.date, [yesterday, today])),
      offDates(db, today, today),
      loadActivePlan(db, today),
      missedYesterday(db, today, s),
    ]);

    const scheduled = orderRoutines(
      active.filter((r) => isScheduled(r.days, today) && activeOn(r, today, s)),
      sessionList,
    );
    // Filter by date only: an IN list of routine ids could pass D1's 100 bound-parameter limit.
    const todays = await db
      .select({ routineId: checkins.routineId, value: checkins.value })
      .from(checkins)
      .where(eq(checkins.date, today));
    const valueOf = new Map(todays.map((t) => [t.routineId, t.value]));

    const todaysReview = reviews.find((r) => r.date === today);
    return c.json({
      date: today,
      time,
      weekday: weekdayIndex(today),
      name: s.name,
      identity: s.identity,
      is_off: off.has(today),
      checkin_open: isCheckinOpen(time, s.checkinTime, s.dayEnd),
      review_done: !!todaysReview,
      // D21: editing tonight's check-in starts from what was saved.
      review: todaysReview
        ? {
            mode: todaysReview.mode,
            sessions_done: todaysReview.sessionsDone,
            tomorrow_target: todaysReview.tomorrowTarget,
            note: todaysReview.note,
          }
        : null,
      tomorrow_target: reviews.find((r) => r.date === yesterday)?.tomorrowTarget ?? null,
      plan_week: plan?.current ?? null,
      minimum_text: minimumText(scheduled),
      missed_yesterday: missed,
      sessions: [...sessionList].sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id)).map(snake),
      routines: scheduled.map((r) => ({ ...snake(r), checkin: valueOf.get(r.id) ?? null })),
    });
  });
}
