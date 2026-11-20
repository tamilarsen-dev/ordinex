import { describe, expect, it } from "vitest";
import { applyCell, cellTone } from "../src/web/lib/log";
import { weekOf } from "../src/web/lib/plan";
import { percent } from "../src/web/lib/status";
import { formatShortDay, weekdayOf } from "../src/web/lib/today";
import type { Stats } from "../src/web/lib/types";

const stats: Stats = {
  from: "2026-11-19",
  to: "2026-11-20",
  routines: [
    {
      id: "a",
      name: "Read",
      color: "#1971C2",
      archived: false,
      cells: [
        { date: "2026-11-19", scheduled: true, off: false, value: null },
        { date: "2026-11-20", scheduled: true, off: false, value: "full" },
      ],
      consistency_7: 0.5,
      consistency_28: null,
    },
  ],
  days: [],
  reviews: { done: 0, total: 0 },
};

describe("Log helpers", () => {
  it("applyCell replaces only the matching cell", () => {
    const next = applyCell(stats, "a", "2026-11-19", "minimum");
    expect(next.routines[0]!.cells.map((c) => c.value)).toEqual(["minimum", "full"]);
    expect(stats.routines[0]!.cells[0]!.value).toBeNull();
  });

  it("cellTone: done uses the routine colour, off and unscheduled read differently", () => {
    const base = { date: "2026-11-19", scheduled: true, off: false, value: null };
    expect(cellTone({ ...base, value: "full" }, "#1971C2")).toMatchObject({ fill: "#1971C2", label: "Done" });
    expect(cellTone({ ...base, value: "minimum" }, "#1971C2").label).toBe("Minimum");
    expect(cellTone({ ...base, off: true }, "#1971C2").label).toBe("Off");
    expect(cellTone({ ...base, scheduled: false }, "#1971C2").label).toBe("Not scheduled");
    expect(cellTone(base, "#1971C2").label).toBe("Empty");
  });

  it("percent rounds and shows a dash for nothing countable", () => {
    expect(percent(0.857)).toBe("86%");
    expect(percent(null)).toBe("—");
  });

  it("formatShortDay and weekdayOf", () => {
    expect(formatShortDay("2026-11-20")).toBe("Fri 20 Nov");
    expect(weekdayOf("2026-11-23")).toBe(0);
  });

  it("weekOf follows the server rule and stays inside the plan", () => {
    const plan = { start_date: "2026-11-16", weeks: [1, 2].map((n) => ({ week_no: n, title: "", topics: [] })) };
    expect(weekOf(plan, "2026-11-16")).toBe(1);
    expect(weekOf(plan, "2026-11-23")).toBe(2);
    expect(weekOf(plan, "2026-11-30")).toBeNull();
    expect(weekOf(plan, "2026-11-15")).toBeNull();
    expect(weekOf(null, "2026-11-20")).toBeNull();
  });
});
