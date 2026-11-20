import { describe, expect, it } from "vitest";
import { checkinHeading, doneLine, targetQuestion } from "../src/web/lib/checkin";

const week = { week_no: 1, title: "terminal, Git, JS core", topics: ["closures"] };

describe("check-in copy (SPEC §5.1)", () => {
  it("heading with a plan week", () => {
    expect(checkinHeading("Tamil", 3, week)).toBe("Evening, Tamil — check-in for Thursday, Week 1 (terminal, Git, JS core).");
  });

  it("heading without a plan", () => {
    expect(checkinHeading("Tamil", 4, null)).toBe("Evening, Tamil — check-in for Friday.");
  });

  it("target question mentions the week when there is one", () => {
    expect(targetQuestion(week)).toBe("Tomorrow's specific target for Week 1?");
    expect(targetQuestion(null)).toBe("Tomorrow's specific target?");
  });

  it("done line", () => {
    expect(doneLine(3, week)).toBe("Check-in for Thursday, Week 1 saved.");
    expect(doneLine(4, null)).toBe("Check-in for Friday saved.");
  });
});
