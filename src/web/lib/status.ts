import type { CheckinValue } from "./types";

export type Tone = "gray" | "green" | "yellow" | "red" | "blue";

/** How each check-in value reads as a status tag. */
export const STATUS: Record<CheckinValue, { label: string; tone: Tone }> = {
  full: { label: "Done", tone: "green" },
  minimum: { label: "Minimum", tone: "yellow" },
  missed: { label: "Missed", tone: "red" },
  off: { label: "Off", tone: "gray" },
};

export const STATUS_ORDER: CheckinValue[] = ["full", "minimum", "missed", "off"];

/** "0.857" → "86%"; nothing countable → "—". */
export function percent(ratio: number | null): string {
  return ratio === null ? "—" : `${Math.round(ratio * 100)}%`;
}
