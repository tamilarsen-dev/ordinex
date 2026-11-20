import { and, eq, inArray, isNull } from "drizzle-orm";
import { pushPayload, type PushPayload } from "../../shared/push";
import { addDays, isScheduled, weekdayIndex } from "../../shared/time";
import { ulid } from "../../shared/ulid";
import type { Db } from "../db/client";
import { checkins, dailyReviews, notificationLog, routines, type RoutineRow, type SettingsRow } from "../db/schema";
import type { Deps } from "../deps";
import type { Bindings } from "../env";
import { sendToAll } from "../push/send";
import { routineTestPayload as routinePayload } from "../routes/push";
import { loadDay } from "./day";
import { activeOn, missedYesterday } from "./derived";
import { offDates } from "./off";
import { loadActivePlan } from "./plan";

/**
 * SPEC §6.2 dispatcher, run by the cron every 5 minutes (D24).
 *
 * 1. Work out today's reminders and their due times (local wall clock).
 * 2. Due now = due within the last CATCH_UP_MIN minutes and not yet in notification_log.
 * 3. Quiet hours or the daily cap → log them as skipped; nothing is sent.
 * 4. Otherwise also take reminders due within the next `bundle_window_min`, claim all of them
 *    in notification_log first (the UNIQUE key makes a second run claim nothing), then send
 *    one push. Claim-then-send means a reminder is never sent twice.
 */

/** How far back a run looks. Wider than the 5-minute cron so one skipped or late run loses nothing. */
export const CATCH_UP_MIN = 15;
const NUDGE_BEFORE_CHECKIN_MIN = 120;

type Kind = "routine" | "checkin" | "morning" | "nudge";

export type Reminder = {
  kind: Kind;
  /** Routine id for kind "routine", else "" (D2). */
  refId: string;
  /** Local wall-clock time "HH:MM". */
  due: string;
  payload: PushPayload;
  /** One line for a bundled push. */
  line: string;
};

export type DispatchResult =
  | { status: "not_onboarded" | "off" | "nothing_due" | "already_claimed" }
  | { status: "skipped_quiet" | "skipped_cap"; date: string; reminders: string[] }
  | { status: "sent" | "failed"; date: string; reminders: string[]; sent: number; failed: number; removed: number };

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const fromMin = (m: number) => {
  const v = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
};

/**
 * Minutes since the day started at `day_end`. A logical day runs from day_end to day_end, so
 * a 00:30 reminder with day_end 03:00 comes after a 23:00 one on the same day.
 */
export function dayMinute(hhmm: string, dayEnd: string): number {
  return (toMin(hhmm) - toMin(dayEnd) + 1440) % 1440;
}

/** Quiet hours are [start, end), wrapping past midnight; start = end means no quiet hours. */
export function inQuietHours(time: string, start: string, end: string): boolean {
  const t = toMin(time);
  const s = toMin(start);
  const e = toMin(end);
  if (s === e) return false;
  return s < e ? t >= s && t < e : t >= s || t < e;
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Today's reminders whose conditions hold right now (SPEC §6.1). Due times are not filtered here. */
export async function todaysReminders(db: Db, s: SettingsRow, today: string): Promise<Reminder[]> {
  const yesterday = addDays(today, -1);
  const [active, todays, reviews, plan, missed] = await Promise.all([
    db.select().from(routines).where(isNull(routines.archivedAt)),
    db.select({ routineId: checkins.routineId }).from(checkins).where(eq(checkins.date, today)),
    db.select().from(dailyReviews).where(inArray(dailyReviews.date, [yesterday, today])),
    loadActivePlan(db, today),
    missedYesterday(db, today, s),
  ]);
  const checkedIn = new Set(todays.map((c) => c.routineId));
  const out: Reminder[] = [];

  // routine: its own time, on scheduled days, until it has any check-in today.
  for (const r of active) {
    if (!r.time || !isScheduled(r.days, today) || !activeOn(r, today, s) || checkedIn.has(r.id)) continue;
    out.push({ kind: "routine", refId: r.id, due: r.time, payload: routinePayload(r, today), line: `${r.name}: minimum ${r.minimumVersion}` });
  }

  // checkin: at checkin_time, until tonight's review exists.
  if (!reviews.some((r) => r.date === today)) {
    const week = plan?.current;
    const where = week ? `, Week ${week.week_no} (${week.title})` : "";
    out.push({
      kind: "checkin",
      refId: "",
      due: s.checkinTime,
      line: "Evening check-in",
      payload: pushPayload.parse({
        title: `Evening, ${s.name}`,
        body: `Check-in for ${WEEKDAYS[weekdayIndex(today)]}${where}.`,
        tag: "checkin",
        url: "/checkin",
        actions: [{ action: "open", title: "Open" }],
      }),
    });
  }

  // morning: at morning_time, when last night set a target.
  const target = reviews.find((r) => r.date === yesterday)?.tomorrowTarget?.trim();
  if (target) {
    out.push({
      kind: "morning",
      refId: "",
      due: s.morningTime,
      line: `Today's target: ${target}`,
      payload: pushPayload.parse({
        title: "Today's target",
        body: target,
        tag: "morning",
        url: "/",
        actions: [{ action: "open", title: "Open" }],
      }),
    });
  }

  // nudge: 2 h before check-in, after a missed day (never miss twice).
  if (missed.length) {
    const byId = new Map(active.map((r) => [r.id, r]));
    const list = missed.map((id) => byId.get(id)).filter((r): r is RoutineRow => !!r && !checkedIn.has(r.id));
    if (list.length) {
      const one = list.length === 1 ? list[0]! : null;
      out.push({
        kind: "nudge",
        refId: "",
        due: fromMin(toMin(s.checkinTime) - NUDGE_BEFORE_CHECKIN_MIN),
        line: "Yesterday slipped: the minimum is enough today",
        payload: pushPayload.parse({
          title: "Yesterday slipped",
          body: `Today, just the minimum: ${list.map((r) => r.minimumVersion).join(", ")}.`,
          tag: "nudge",
          url: "/",
          actions: one ? [{ action: "minimum", title: "Minimum" }] : [{ action: "open", title: "Open" }],
          ...(one ? { checkin: { routine_id: one.id, date: today } } : {}),
        }),
      });
    }
  }
  return out;
}

/** Several reminders as one push. Full/Minimum act on one routine, so a bundle only opens the app. */
export function bundlePayload(list: Reminder[]): PushPayload {
  if (list.length === 1) return list[0]!.payload;
  return pushPayload.parse({
    title: `${list.length} reminders`,
    body: list.map((r) => r.line).join("\n"),
    tag: "bundle",
    url: list.some((r) => r.kind === "checkin") ? "/checkin" : "/",
    actions: [{ action: "open", title: "Open" }],
  });
}

/** D1 allows 100 bound parameters per statement; a log row has 7. */
function chunks<T>(list: T[], size = 10): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

const label = (r: Reminder) => (r.refId ? `${r.kind}:${r.refId}` : r.kind);

export async function dispatch(db: Db, env: Bindings, deps: Deps, now: Date): Promise<DispatchResult> {
  const day = await loadDay(db, now);
  if (!day) return { status: "not_onboarded" };
  const { settings: s, today, time } = day;
  if ((await offDates(db, today, today)).has(today)) return { status: "off" };

  const logged = await db.select().from(notificationLog).where(eq(notificationLog.date, today));
  const done = new Set(logged.map((l) => `${l.kind}|${l.refId}`));
  const pending = (await todaysReminders(db, s, today)).filter((r) => !done.has(`${r.kind}|${r.refId}`));

  const nowM = dayMinute(time, s.dayEnd);
  const dueNow = pending.filter((r) => {
    const m = dayMinute(r.due, s.dayEnd);
    return m <= nowM && m > nowM - CATCH_UP_MIN;
  });
  if (!dueNow.length) return { status: "nothing_due" };

  const stamp = now.toISOString();
  const rows = (list: Reminder[], status: "sent" | "skipped_quiet" | "skipped_cap") =>
    list.map((r) => ({ id: ulid(), date: today, kind: r.kind, refId: r.refId, sentAt: stamp, status, createdAt: stamp }));
  const logAll = async (list: Reminder[], status: "skipped_quiet" | "skipped_cap") => {
    for (const part of chunks(rows(list, status))) await db.insert(notificationLog).values(part).onConflictDoNothing();
    return { status, date: today, reminders: list.map(label) };
  };

  if (inQuietHours(time, s.quietStart, s.quietEnd)) return logAll(dueNow, "skipped_quiet");

  // The cap counts pushes, not reminders: a bundle's rows share one sent_at.
  const pushesToday = new Set(logged.filter((l) => l.status === "sent").map((l) => l.sentAt)).size;
  if (s.maxPushPerDay !== null && pushesToday >= s.maxPushPerDay) return logAll(dueNow, "skipped_cap");

  // Bundling: reminders due soon ride along instead of buzzing again a few minutes later.
  const soon = pending.filter((r) => {
    const m = dayMinute(r.due, s.dayEnd);
    return m > nowM && m <= nowM + s.bundleWindowMin;
  });
  const batch = [...dueNow, ...soon];

  // Claim first: a concurrent or retried run inserts nothing and sends nothing.
  const claimed: (typeof notificationLog.$inferSelect)[] = [];
  for (const part of chunks(rows(batch, "sent"))) {
    claimed.push(...(await db.insert(notificationLog).values(part).onConflictDoNothing().returning()));
  }
  const mine = batch.filter((r) => claimed.some((c) => c.kind === r.kind && c.refId === r.refId));
  if (!mine.length) return { status: "already_claimed" };

  const result = await sendToAll(db, bundlePayload(mine), env, deps.fetchFn, deps.now);
  const ok = result.sent > 0;
  if (!ok) {
    await db
      .update(notificationLog)
      .set({ status: "failed" })
      .where(and(eq(notificationLog.date, today), eq(notificationLog.sentAt, stamp), eq(notificationLog.status, "sent")));
  }
  return { status: ok ? "sent" : "failed", date: today, reminders: mine.map(label), ...result };
}
