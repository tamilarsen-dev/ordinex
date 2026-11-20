import type { CheckinValue, Today } from "./types";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Monday = 0, as the API sends it. */
export function weekdayName(index: number): string {
  return WEEKDAYS[index] ?? "";
}

/** Greeting from the server's local time (D18), never the device clock. */
export function greeting(time: string): string {
  if (time >= "04:00" && time < "12:00") return "Morning";
  if (time >= "12:00" && time < "18:00") return "Afternoon";
  return "Evening";
}

/** Today with one routine's check-in replaced: the optimistic update before the server answers. */
export function withCheckin(today: Today, routineId: string, value: CheckinValue): Today {
  return {
    ...today,
    routines: today.routines.map((r) => (r.id === routineId ? { ...r, checkin: value } : r)),
  };
}

/** Routines done today (full or minimum). */
export function doneCount(today: Today): number {
  return today.routines.filter((r) => r.checkin === "full" || r.checkin === "minimum").length;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-11-20" → "Friday, 20 November". Built by hand: ICU output differs between runtimes, and a calendar day must not shift by time zone. */
export function formatDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${weekdayName((d.getUTCDay() + 6) % 7)}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

const SHORT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "2026-11-20" → "Fri 20 Nov". */
export function formatShortDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${SHORT_DAYS[(d.getUTCDay() + 6) % 7]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]!.slice(0, 3)}`;
}

/** Monday = 0 for a local date string. */
export function weekdayOf(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}
