import { describe, expect, it } from "vitest";
import { contrastRatio, readableOn, ROUTINE_COLORS } from "../src/web/lib/color";
import { routinePatch } from "../src/shared/api";
import { routineDraft } from "../src/web/lib/routine";
import type { Routine } from "../src/web/lib/types";

describe("routineDraft", () => {
  it("keeps only editable fields, so PATCH /routines/:id accepts it", () => {
    // A row as GET /routines sends it, including server-only fields.
    const row = {
      id: "01ABC",
      name: "Read",
      identity: "",
      full_version: "20 pages",
      minimum_version: "1 page",
      after_what: "",
      time: null,
      place: "",
      days: "1111111",
      color: "#08805F",
      session_id: null,
      sort: 2,
      archived_at: null,
      created_at: "2026-11-20T00:00:00.000Z",
      updated_at: "2026-11-20T00:00:00.000Z",
    } as Routine;

    const draft = routineDraft(row);
    expect(Object.keys(draft).sort()).toEqual(
      ["after_what", "color", "days", "full_version", "identity", "minimum_version", "name", "place", "session_id", "time"],
    );
    expect(routinePatch.safeParse(draft).success).toBe(true);
    expect(routinePatch.safeParse(row).success).toBe(false);
  });
});

describe("routine colours", () => {
  it.each(ROUTINE_COLORS)("%s gets pill text with at least 4.5:1 contrast (WCAG AA)", (color) => {
    expect(contrastRatio(color, readableOn(color))).toBeGreaterThanOrEqual(4.5);
  });

  it("picks the text colour with more contrast", () => {
    expect(readableOn("#E0A100")).toBe("#14201A");
    expect(readableOn("#08805F")).toBe("#FFFFFF");
  });
});
