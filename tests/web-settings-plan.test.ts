import { describe, expect, it } from "vitest";
import { planInput, settingsPatch } from "../src/shared/api";
import { emptyWeek, planToInput, topicsFromText, topicsToText, type PlanDraft } from "../src/web/lib/plan";
import { capFromText, changedSettings, type SettingsDraft } from "../src/web/lib/settings";

const original: SettingsDraft = {
  name: "Tester",
  timezone: "Asia/Jakarta",
  identity: "",
  day_end: "03:00",
  checkin_time: "20:00",
  morning_time: "07:00",
  quiet_start: "22:00",
  quiet_end: "07:00",
  max_push_per_day: null,
  bundle_window_min: 10,
};

describe("changedSettings", () => {
  it("returns only the fields that changed, trimmed, and passes the API schema", () => {
    const patch = changedSettings(original, { ...original, name: "  New  ", checkin_time: "21:00" });
    expect(patch).toEqual({ name: "New", checkin_time: "21:00" });
    expect(settingsPatch.safeParse(patch).success).toBe(true);
  });

  it("is empty when nothing changed, including whitespace-only edits", () => {
    expect(changedSettings(original, { ...original, name: "Tester " })).toEqual({});
  });

  it("includes a cap going back to null", () => {
    expect(changedSettings({ ...original, max_push_per_day: 5 }, original)).toEqual({ max_push_per_day: null });
  });
});

describe("capFromText", () => {
  it.each([
    ["", null],
    ["  ", null],
    ["0", 0],
    ["12", 12],
  ])("%j → %j", (text, expected) => {
    expect(capFromText(text)).toBe(expected);
  });
});

describe("topics", () => {
  it("splits on commas, trims and drops empties", () => {
    expect(topicsFromText(" arrays,  two pointers ,, ")).toEqual(["arrays", "two pointers"]);
  });

  it("round-trips through text", () => {
    expect(topicsFromText(topicsToText(["a", "b c"]))).toEqual(["a", "b c"]);
  });
});

describe("planToInput", () => {
  const draft: PlanDraft = {
    name: " DSA 12 weeks ",
    start_date: "2026-11-16",
    weeks: [
      { title: " Arrays ", topics: "two sum, sliding window" },
      { ...emptyWeek(), title: "Trees" },
    ],
  };

  it("numbers weeks in order from 1 and parses topics", () => {
    const input = planToInput(draft);
    expect(input).toEqual({
      name: "DSA 12 weeks",
      start_date: "2026-11-16",
      weeks: [
        { week_no: 1, title: "Arrays", topics: ["two sum", "sliding window"] },
        { week_no: 2, title: "Trees", topics: [] },
      ],
    });
    expect(planInput.safeParse(input).success).toBe(true);
  });
});
