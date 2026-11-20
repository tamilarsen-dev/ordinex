import { describe, expect, it } from "vitest";
import { doneCount, greeting, weekdayName, withCheckin } from "../src/web/lib/today";
import type { Today } from "../src/web/lib/types";

const base = (): Today => ({
  date: "2026-11-20",
  time: "12:00",
  weekday: 4,
  name: "Tester",
  identity: "",
  is_off: false,
  checkin_open: false,
  review_done: false,
  review: null,
  tomorrow_target: null,
  plan_week: null,
  minimum_text: "",
  missed_yesterday: [],
  sessions: [],
  routines: [
    { id: "A", checkin: null } as Today["routines"][number],
    { id: "B", checkin: "full" } as Today["routines"][number],
  ],
});

describe("greeting", () => {
  it.each([
    ["04:00", "Morning"],
    ["11:59", "Morning"],
    ["12:00", "Afternoon"],
    ["17:59", "Afternoon"],
    ["18:00", "Evening"],
    ["01:30", "Evening"],
    ["03:59", "Evening"],
  ])("%s → %s", (time, expected) => {
    expect(greeting(time)).toBe(expected);
  });
});

describe("withCheckin", () => {
  it("sets one routine's value without touching the others or the input", () => {
    const before = base();
    const after = withCheckin(before, "A", "minimum");
    expect(after.routines.map((r) => r.checkin)).toEqual(["minimum", "full"]);
    expect(before.routines[0]?.checkin).toBeNull();
  });

  it("leaves data unchanged for an unknown routine", () => {
    expect(withCheckin(base(), "Z", "full").routines.map((r) => r.checkin)).toEqual([null, "full"]);
  });
});

describe("doneCount", () => {
  it("counts full and minimum, not missed or off", () => {
    const t = withCheckin(withCheckin(base(), "A", "off"), "B", "minimum");
    expect(doneCount(t)).toBe(1);
    expect(doneCount(base())).toBe(1);
  });
});

describe("weekdayName", () => {
  it("Monday = 0", () => {
    expect(weekdayName(0)).toBe("Monday");
    expect(weekdayName(4)).toBe("Friday");
    expect(weekdayName(6)).toBe("Sunday");
  });
});

describe("readableOn", () => {
  it("picks dark text on light colours and white on dark ones", async () => {
    const { readableOn } = await import("../src/web/lib/color");
    expect(readableOn("#1971C2")).toBe("#FFFFFF");
    expect(readableOn("#FFD84D")).toBe("#14201A");
    expect(readableOn("#14201A")).toBe("#FFFFFF");
  });
});

describe("formatDay", () => {
  it("formats a calendar day without shifting it", async () => {
    const { formatDay } = await import("../src/web/lib/today");
    expect(formatDay("2026-11-20")).toBe("Friday, 20 November");
    expect(formatDay("2026-01-01")).toBe("Thursday, 1 January");
  });
});
