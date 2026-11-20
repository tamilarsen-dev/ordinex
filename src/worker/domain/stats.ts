import { and, gte, lte } from "drizzle-orm";
import { addDays, isScheduled } from "../../shared/time";
import type { Db } from "../db/client";
import { checkins, dailyReviews, routines, type CheckinValue, type SettingsRow } from "../db/schema";
import { activeOn, localDayOf } from "./derived";
import { offDates } from "./off";

export type StatCell = {
  date: string;
  /** Routine existed and its days mask includes this weekday. */
  scheduled: boolean;
  /** The whole day was off (D6). */
  off: boolean;
  value: CheckinValue | null;
  isToday: boolean;
};

const DONE = new Set<CheckinValue | null>(["full", "minimum"]);

/**
 * SPEC §4.3 consistency with D6 + D8: (full + minimum) / scheduled days that were not off.
 * Today only counts once it is done, so the ratio does not drop every morning. Nothing countable → null.
 */
export function consistency(cells: StatCell[]): number | null {
  const counted = cells.filter(
    (c) => c.scheduled && !c.off && c.value !== "off" && (!c.isToday || DONE.has(c.value)),
  );
  if (!counted.length) return null;
  return counted.filter((c) => DONE.has(c.value)).length / counted.length;
}

export async function buildStats(db: Db, s: SettingsRow, today: string, days: number) {
  const from = addDays(today, -(days - 1));
  const dates: string[] = [];
  for (let d = from; d <= today; d = addDays(d, 1)) dates.push(d);

  const [all, rows, reviews, off] = await Promise.all([
    db.select().from(routines),
    db.select().from(checkins).where(and(gte(checkins.date, from), lte(checkins.date, today))),
    db.select().from(dailyReviews).where(and(gte(dailyReviews.date, from), lte(dailyReviews.date, today))),
    offDates(db, from, today),
  ]);
  const value = new Map(rows.map((r) => [`${r.routineId}|${r.date}`, r.value]));

  // Active routines plus those archived inside the window.
  const shown = all
    .filter((r) => r.archivedAt === null || localDayOf(r.archivedAt, s) > from)
    .sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id));

  const routineStats = shown.map((r) => {
    const cells: StatCell[] = dates.map((date) => ({
      date,
      scheduled: isScheduled(r.days, date) && activeOn(r, date, s),
      off: off.has(date),
      value: value.get(`${r.id}|${date}`) ?? null,
      isToday: date === today,
    }));
    return {
      id: r.id,
      name: r.name,
      color: r.color,
      archived: r.archivedAt !== null,
      cells: cells.map(({ date, scheduled, off, value }) => ({ date, scheduled, off, value })),
      consistency_7: consistency(cells.slice(-7)),
      consistency_28: consistency(cells.slice(-28)),
    };
  });

  const reviewed = new Set(reviews.filter((r) => r.mode !== "off").map((r) => r.date));
  const countable = dates.filter((d) => !off.has(d) && (d !== today || reviewed.has(d)));
  const reviewOf = new Map(reviews.map((r) => [r.date, r]));
  return {
    from,
    to: today,
    routines: routineStats,
    // D22: one row per day for the Log table, newest last like the cells.
    days: dates.map((date) => {
      const r = reviewOf.get(date);
      return {
        date,
        off: off.has(date),
        review: r
          ? { mode: r.mode, sessions_done: r.sessionsDone, tomorrow_target: r.tomorrowTarget, note: r.note }
          : null,
      };
    }),
    reviews: { done: countable.filter((d) => reviewed.has(d)).length, total: countable.length },
  };
}
