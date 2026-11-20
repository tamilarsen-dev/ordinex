import { weekdayName } from "./today";
import type { PlanWeek } from "./types";

/** SPEC §5.1 copy. The weekday and week come from /today, never the device clock. */

const weekPart = (week: PlanWeek | null) => (week ? `, Week ${week.week_no}` : "");

export function checkinHeading(name: string, weekday: number, week: PlanWeek | null): string {
  const title = week ? ` (${week.title})` : "";
  return `Evening, ${name} — check-in for ${weekdayName(weekday)}${weekPart(week)}${title}.`;
}

export function targetQuestion(week: PlanWeek | null): string {
  return week ? `Tomorrow's specific target for Week ${week.week_no}?` : "Tomorrow's specific target?";
}

export function doneLine(weekday: number, week: PlanWeek | null): string {
  return `Check-in for ${weekdayName(weekday)}${weekPart(week)} saved.`;
}
