import type { Routine } from "./types";

const SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "1111100" → "Weekdays". The mask is Mon..Sun. */
export function daysLabel(days: string): string {
  if (days === "1111111") return "Every day";
  if (days === "1111100") return "Weekdays";
  if (days === "0000011") return "Weekends";
  const names = SHORT.filter((_, i) => days[i] === "1");
  return names.length ? names.join(", ") : "No days";
}

export const DAY_SHORT = SHORT;

export const ROUTINE_FIELDS = [
  "name",
  "identity",
  "full_version",
  "minimum_version",
  "after_what",
  "time",
  "place",
  "days",
  "color",
  "session_id",
] as const satisfies readonly (keyof Routine)[];

/** The fields a person edits. `routinePatch` is strict, so server-only fields (id, sort, timestamps) must not be sent. */
export type RoutineDraft = Pick<Routine, (typeof ROUTINE_FIELDS)[number]>;

export const routineDraft = (r: Routine): RoutineDraft =>
  Object.fromEntries(ROUTINE_FIELDS.map((k) => [k, r[k]])) as RoutineDraft;
