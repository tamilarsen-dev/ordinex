import { beforeEach, describe, expect, it } from "vitest";
import { toCsv } from "../src/worker/domain/csv";
import { call, createRoutine, createSession, onboard, resetDb } from "./helpers/api";

describe("toCsv", () => {
  it("quotes commas, quotes and newlines; CRLF line ends; null → empty", () => {
    expect(toCsv([["a,b", 'say "hi"', "line1\nline2", null, 3]])).toBe('"a,b","say ""hi""","line1\nline2",,3\r\n');
  });
});

describe("GET /export.csv", () => {
  beforeEach(async () => {
    await resetDb();
    await onboard();
  });

  it("exports check-ins then reviews with a correct header and escaping", async () => {
    const s = await createSession("Main, evening");
    const r = await createRoutine({ name: 'DSA "hard"' }, { now: new Date("2026-11-10T05:00:00Z") });
    await call("PUT", "/checkins", { routine_id: r, date: "2026-11-19", value: "full", source: "notification" });
    await call("PUT", "/reviews/2026-11-19", {
      mode: "normal",
      sessions_done: [s],
      tomorrow_target: "closures, scope",
      note: 'Tired, but "ok"\nTomorrow better',
    });

    const res = await call("GET", "/export.csv");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="ordinex-export-2026-11-20.csv"');
    expect(await res.text()).toBe(
      "type,date,routine,value,source,mode,sessions_done,tomorrow_target,note\r\n" +
        'checkin,2026-11-19,"DSA ""hard""",full,notification,,,,\r\n' +
        'review,2026-11-19,,,,normal,"Main, evening","closures, scope","Tired, but ""ok""\nTomorrow better"\r\n',
    );
  });

  it("before onboarding → 409", async () => {
    await resetDb();
    expect((await call("GET", "/export.csv")).status).toBe(409);
  });
});
