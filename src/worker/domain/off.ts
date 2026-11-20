import { and, eq, gte, isNull, lte, or } from "drizzle-orm";
import { addDays } from "../../shared/time";
import type { Db } from "../db/client";
import { dailyReviews, offPeriods } from "../db/schema";

/**
 * Off dates within [from, to] (D6): inside an off period (inclusive range, open end = still off)
 * or a day whose evening review chose mode "off".
 */
export async function offDates(db: Db, from: string, to: string): Promise<Set<string>> {
  const out = new Set<string>();
  const periods = await db
    .select()
    .from(offPeriods)
    .where(and(lte(offPeriods.startDate, to), or(isNull(offPeriods.endDate), gte(offPeriods.endDate, from))));
  for (const p of periods) {
    const start = p.startDate > from ? p.startDate : from;
    const end = p.endDate === null || p.endDate > to ? to : p.endDate;
    for (let d = start; d <= end; d = addDays(d, 1)) out.add(d);
  }
  const reviews = await db
    .select({ date: dailyReviews.date })
    .from(dailyReviews)
    .where(and(eq(dailyReviews.mode, "off"), gte(dailyReviews.date, from), lte(dailyReviews.date, to)));
  for (const r of reviews) out.add(r.date);
  return out;
}
