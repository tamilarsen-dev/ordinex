/**
 * Time rules (SPEC §4.1). Pure functions: no clock, no database.
 * Dates are local calendar days "YYYY-MM-DD"; times are "HH:MM" (24 h).
 */

const DAY_MS = 86_400_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Wall-clock calendar date and time in `timeZone`, ignoring `day_end`. */
export function localClock(now: Date, timeZone: string): { date: string; time: string } {
  const parts: Record<string, string> = {};
  for (const p of formatter(timeZone).formatToParts(now)) parts[p.type] = p.value;
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** The logical day: before `dayEnd` the previous calendar day is still open. */
export function localDate(now: Date, timeZone: string, dayEnd: string): string {
  const { date, time } = localClock(now, timeZone);
  return time < dayEnd ? addDays(date, -1) : date;
}

function toUtcMs(date: string): number {
  const [y = 0, m = 1, d = 1] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: string, n: number): string {
  return fromUtcMs(toUtcMs(date) + n * DAY_MS);
}

/** `to − from` in whole days. */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** Monday = 0 … Sunday = 6. */
export function weekdayIndex(date: string): number {
  return (new Date(toUtcMs(date)).getUTCDay() + 6) % 7;
}

/** `days` is a Mon..Sun mask such as "1111100". */
export function isScheduled(days: string, date: string): boolean {
  return days[weekdayIndex(date)] === "1";
}

export function isValidTimeZone(tz: string): boolean {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The evening check-in is open from `checkinTime` until the day closes at `dayEnd`. */
export function isCheckinOpen(time: string, checkinTime: string, dayEnd: string): boolean {
  // checkin_time after midnight (e.g. 00:30 with day_end 03:00): the window never wraps.
  if (checkinTime < dayEnd) return time >= checkinTime && time < dayEnd;
  return time >= checkinTime || time < dayEnd;
}
