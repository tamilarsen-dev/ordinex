import { eq } from "drizzle-orm";
import { addDays, isScheduled, localDate } from "../../shared/time";
import type { Db } from "../db/client";
import { checkins, routines, sessions, type RoutineRow, type SessionRow, type SettingsRow } from "../db/schema";
import { offDates } from "./off";

/** The local day a timestamp falls on, under the owner's day rules. */
export function localDayOf(iso: string, s: Pick<SettingsRow, "timezone" | "dayEnd">): string {
  return localDate(new Date(iso), s.timezone, s.dayEnd);
}

/** Was the routine active (created, not yet archived) on `date`? */
export function activeOn(r: RoutineRow, date: string, s: Pick<SettingsRow, "timezone" | "dayEnd">): boolean {
  if (localDayOf(r.createdAt, s) > date) return false;
  return r.archivedAt === null || localDayOf(r.archivedAt, s) > date;
}

/** Routines in display order: session sort, then routine sort; routines without a session last. */
export function orderRoutines(list: RoutineRow[], sessionList: SessionRow[]): RoutineRow[] {
  const rank = new Map(sessionList.map((s) => [s.id, [s.sort, s.id] as const]));
  const key = (r: RoutineRow) => rank.get(r.sessionId ?? "") ?? [Number.MAX_SAFE_INTEGER, ""];
  return [...list].sort((a, b) => {
    const [as, aid] = key(a);
    const [bs, bid] = key(b);
    return as - bs || aid.localeCompare(bid) || a.sort - b.sort || a.id.localeCompare(b.id);
  });
}

/** SPEC §4.3 minimum-day text, e.g. "1 commit, 1 easy problem, 10 min English". */
export function minimumText(ordered: RoutineRow[]): string {
  return ordered
    .map((r) => r.minimumVersion.trim())
    .filter(Boolean)
    .join(", ");
}

/** SPEC §4.3 "missed yesterday": scheduled, active, no full/minimum/off check-in, and yesterday not off. */
export async function missedYesterday(db: Db, today: string, s: SettingsRow): Promise<string[]> {
  const yesterday = addDays(today, -1);
  if ((await offDates(db, yesterday, yesterday)).has(yesterday)) return [];
  const all = await db.select().from(routines);
  const due = all.filter((r) => isScheduled(r.days, yesterday) && activeOn(r, yesterday, s));
  if (!due.length) return [];
  // Filter by date only: an IN list of routine ids could pass D1's 100 bound-parameter limit.
  const done = await db
    .select({ routineId: checkins.routineId, value: checkins.value })
    .from(checkins)
    .where(eq(checkins.date, yesterday));
  const covered = new Set(done.filter((c) => c.value !== "missed").map((c) => c.routineId));
  const ordered = orderRoutines(due, await db.select().from(sessions));
  return ordered.filter((r) => !covered.has(r.id)).map((r) => r.id);
}
