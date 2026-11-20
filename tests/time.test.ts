import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  isCheckinOpen,
  isScheduled,
  isValidTimeZone,
  localClock,
  localDate,
  weekdayIndex,
} from "../src/shared/time";

describe("localDate", () => {
  const cases: [string, string, string, string, string][] = [
    ["Jakarta 23:59", "2026-11-20T16:59:00Z", "Asia/Jakarta", "03:00", "2026-11-20"],
    ["Jakarta 00:00 counts for the previous day", "2026-11-20T17:00:00Z", "Asia/Jakarta", "03:00", "2026-11-20"],
    ["Jakarta 02:59 still the previous day", "2026-11-20T19:59:00Z", "Asia/Jakarta", "03:00", "2026-11-20"],
    ["Jakarta 03:00 starts the new day", "2026-11-20T20:00:00Z", "Asia/Jakarta", "03:00", "2026-11-21"],
    ["day_end 00:00 is plain midnight", "2026-11-20T17:00:00Z", "Asia/Jakarta", "00:00", "2026-11-21"],
    ["negative offset", "2026-11-21T05:00:00Z", "America/Los_Angeles", "03:00", "2026-11-20"],
    ["half-hour offset", "2026-11-20T21:29:00Z", "Asia/Kolkata", "03:00", "2026-11-20"],
    ["+14 zone", "2026-11-20T13:00:00Z", "Pacific/Kiritimati", "03:00", "2026-11-21"],
    ["DST spring forward, 01:30 CET", "2026-03-29T00:30:00Z", "Europe/Berlin", "03:00", "2026-03-28"],
    ["DST spring forward, 03:00 CEST", "2026-03-29T01:00:00Z", "Europe/Berlin", "03:00", "2026-03-29"],
    ["DST fall back, first 02:30", "2026-10-25T00:30:00Z", "Europe/Berlin", "03:00", "2026-10-24"],
    ["DST fall back, second 02:30", "2026-10-25T01:30:00Z", "Europe/Berlin", "03:00", "2026-10-24"],
    ["DST fall back, 03:00 CET", "2026-10-25T02:00:00Z", "Europe/Berlin", "03:00", "2026-10-25"],
  ];
  it.each(cases)("%s", (_name, iso, tz, dayEnd, expected) => {
    expect(localDate(new Date(iso), tz, dayEnd)).toBe(expected);
  });
});

describe("localClock", () => {
  it("returns wall-clock date and time without day_end", () => {
    expect(localClock(new Date("2026-11-20T17:40:00Z"), "Asia/Jakarta")).toEqual({ date: "2026-11-21", time: "00:40" });
  });
});

describe("date arithmetic", () => {
  it("adds days across leap day, year end and month start", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("counts days between dates", () => {
    expect(daysBetween("2026-11-01", "2026-11-20")).toBe(19);
    expect(daysBetween("2026-11-20", "2026-11-01")).toBe(-19);
  });
  it("weekdayIndex is Monday = 0", () => {
    expect(weekdayIndex("2026-11-20")).toBe(4);
    expect(weekdayIndex("2026-11-23")).toBe(0);
    expect(weekdayIndex("2026-11-22")).toBe(6);
  });
  it("isScheduled reads the Mon..Sun mask", () => {
    expect(isScheduled("1111100", "2026-11-21")).toBe(false);
    expect(isScheduled("1111100", "2026-11-20")).toBe(true);
  });
});

describe("isValidTimeZone", () => {
  it("accepts IANA zones and rejects junk", () => {
    expect(isValidTimeZone("Asia/Jakarta")).toBe(true);
    expect(isValidTimeZone("Mars/Base")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });
});

describe("isCheckinOpen", () => {
  it("opens at checkin_time and stays open until day_end", () => {
    expect(isCheckinOpen("21:30", "21:30", "03:00")).toBe(true);
    expect(isCheckinOpen("21:29", "21:30", "03:00")).toBe(false);
    expect(isCheckinOpen("01:00", "21:30", "03:00")).toBe(true);
    expect(isCheckinOpen("03:00", "21:30", "03:00")).toBe(false);
  });
});

describe("isCheckinOpen with checkin_time after midnight", () => {
  it("opens at checkin_time and closes at day_end, not all day", () => {
    expect(isCheckinOpen("12:00", "00:30", "03:00")).toBe(false);
    expect(isCheckinOpen("23:00", "00:30", "03:00")).toBe(false);
    expect(isCheckinOpen("00:30", "00:30", "03:00")).toBe(true);
    expect(isCheckinOpen("02:59", "00:30", "03:00")).toBe(true);
    expect(isCheckinOpen("03:00", "00:30", "03:00")).toBe(false);
  });
});
