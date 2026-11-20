import { withAlpha } from "./color";
import type { Tone } from "./status";
import type { CheckinValue, StatCell, Stats } from "./types";

/** The evening check-in mode as a tag; `offMode` is a day inside an Off mode period. */
export const MODE_TAG: Record<"normal" | "minimum" | "off" | "offMode", { label: string; tone: Tone }> = {
  normal: { label: "Normal", tone: "blue" },
  minimum: { label: "Minimum", tone: "yellow" },
  off: { label: "Off", tone: "gray" },
  offMode: { label: "Off mode", tone: "gray" },
};

/** Stats with one cell's value replaced: the optimistic update while a past day is saved. */
export function applyCell(stats: Stats, routineId: string, date: string, value: CheckinValue): Stats {
  return {
    ...stats,
    routines: stats.routines.map((r) =>
      r.id === routineId ? { ...r, cells: r.cells.map((c) => (c.date === date ? { ...c, value } : c)) } : r,
    ),
  };
}

/** Fill, outline and label of one heatmap square. */
export function cellTone(c: StatCell, color: string): { fill: string; stroke: string; label: string } {
  if (c.value === "full") return { fill: color, stroke: color, label: "Done" };
  if (c.value === "minimum") return { fill: withAlpha(color, 0.4), stroke: withAlpha(color, 0.4), label: "Minimum" };
  if (c.off || c.value === "off") return { fill: "var(--tag-gray)", stroke: "var(--faint)", label: "Off" };
  if (c.value === "missed") return { fill: "var(--line)", stroke: "var(--line)", label: "Missed" };
  if (!c.scheduled) return { fill: "transparent", stroke: "var(--line)", label: "Not scheduled" };
  return { fill: "var(--line)", stroke: "var(--line)", label: "Empty" };
}
