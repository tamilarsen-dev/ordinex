import { asc } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../db/client";
import { checkins, dailyReviews, routines, sessions } from "../db/schema";
import type { Deps } from "../deps";
import { toCsv } from "../domain/csv";
import { requireDay } from "../domain/day";
import type { AppEnv } from "../env";

const HEADER = ["type", "date", "routine", "value", "source", "mode", "sessions_done", "tomorrow_target", "note"];

/** SPEC §2.1 #9: every check-in and review as one CSV. */
export function exportRoutes(deps: Deps) {
  return new Hono<AppEnv>().get("/", async (c) => {
    const day = await requireDay(c, deps);
    if (day instanceof Response) return day;
    const db = getDb(c.env);
    const [cs, rs, routineList, sessionList] = await Promise.all([
      db.select().from(checkins).orderBy(asc(checkins.date), asc(checkins.id)),
      db.select().from(dailyReviews).orderBy(asc(dailyReviews.date)),
      db.select({ id: routines.id, name: routines.name }).from(routines),
      db.select({ id: sessions.id, name: sessions.name }).from(sessions),
    ]);
    const routineName = new Map(routineList.map((r) => [r.id, r.name]));
    const sessionName = new Map(sessionList.map((s) => [s.id, s.name]));

    const csv = toCsv([
      HEADER,
      ...cs.map((ci) => ["checkin", ci.date, routineName.get(ci.routineId) ?? ci.routineId, ci.value, ci.source, null, null, null, null]),
      ...rs.map((r) => [
        "review",
        r.date,
        null,
        null,
        null,
        r.mode,
        r.sessionsDone.map((id) => sessionName.get(id) ?? id).join("; "),
        r.tomorrowTarget,
        r.note,
      ]),
    ]);
    return c.body(csv, 200, {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="ordinex-export-${day.today}.csv"`,
    });
  });
}
