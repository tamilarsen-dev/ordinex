import { describe, expect, it } from "vitest";
import { sortChanges } from "../src/web/lib/reorder";

describe("sortChanges", () => {
  const before = [
    { id: "A", sort: 0 },
    { id: "B", sort: 1 },
    { id: "C", sort: 2 },
  ];

  it("returns only rows whose position changed", () => {
    expect(sortChanges(before, ["B", "A", "C"])).toEqual([
      { id: "B", sort: 0 },
      { id: "A", sort: 1 },
    ]);
  });

  it("returns nothing when the order is the same", () => {
    expect(sortChanges(before, ["A", "B", "C"])).toEqual([]);
  });

  it("renumbers gaps and duplicates to 0..n-1", () => {
    const messy = [
      { id: "A", sort: 0 },
      { id: "B", sort: 0 },
      { id: "C", sort: 7 },
    ];
    expect(sortChanges(messy, ["A", "B", "C"])).toEqual([
      { id: "B", sort: 1 },
      { id: "C", sort: 2 },
    ]);
  });
});

describe("daysLabel", () => {
  it("names common schedules and lists the rest", async () => {
    const { daysLabel } = await import("../src/web/lib/routine");
    expect(daysLabel("1111111")).toBe("Every day");
    expect(daysLabel("1111100")).toBe("Weekdays");
    expect(daysLabel("0000011")).toBe("Weekends");
    expect(daysLabel("1010100")).toBe("Mon, Wed, Fri");
    expect(daysLabel("0000000")).toBe("No days");
  });
});
