import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { buildImportStatements, parseCsv, parseNotionDate, parseNotionLog } from "../src/shared/notion-import";
import { call, createRoutine, json, onboard, resetDb } from "./helpers/api";

const EXPORT =
  "﻿Judul,Basis,Berhasil,Energi,English,Jenis,Olahraga,Skor,Tanggal\r\n" +
  'Sen 16,3,"Shipped it, finally",4,Penuh,Harian,Minimum,2,"November 16, 2026"\r\n' +
  "Min 15,3,,,Lewat,Harian,Libur,0,2026-11-15\r\n" +
  "Minggu 47,15,,,,Mingguan,,,November 16, 2026 → November 22, 2026\r\n" +
  "Rab 25,0,,,,Harian,,,November 25, 2026\r\n" +
  "Sel 17,3,,,Penuh,Harian,Penuh,2,\"17 November 2026\"\r\n" +
  "Kam 19,3,,,Penuh,Harian,Penuh,2,\"November 19, 2026\"\r\n" +
  "Bad,3,,,Penuh,Harian,,2,11/18/2026\r\n";

describe("parseCsv", () => {
  it("handles BOM, quotes, doubled quotes, embedded newlines and blank lines", () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi""\nbye"\n\n')).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"\nbye'],
    ]);
  });
});

describe("parseNotionDate", () => {
  it("reads Notion's export formats and refuses to guess", () => {
    expect(parseNotionDate("November 5, 2026")).toBe("2026-11-05");
    expect(parseNotionDate("Nov 5, 2026 9:00 AM")).toBe("2026-11-05");
    expect(parseNotionDate("5 November 2026")).toBe("2026-11-05");
    expect(parseNotionDate("5 Desember 2026")).toBe("2026-12-05");
    expect(parseNotionDate("2026-11-05")).toBe("2026-11-05");
    expect(parseNotionDate("2026/11/05")).toBe("2026-11-05");
    expect(parseNotionDate("11/05/2026")).toBeNull();
    expect(parseNotionDate("February 30, 2026")).toBeNull();
    expect(parseNotionDate("")).toBeNull();
  });
});

describe("parseNotionLog", () => {
  it("finds routine columns, skips weekly, empty, future and unreadable rows", () => {
    const { rows, routineColumns, skipped } = parseNotionLog(EXPORT, "2026-11-20");
    expect(routineColumns).toEqual(["English", "Olahraga"]);
    expect(rows.map((r) => r.date)).toEqual(["2026-11-15", "2026-11-16", "2026-11-17", "2026-11-19"]);
    expect(rows[1]).toEqual({
      date: "2026-11-16",
      cells: [
        { column: "English", value: "full" },
        { column: "Olahraga", value: "minimum" },
      ],
      note: "Shipped it, finally\nEnergy 4/5",
    });
    expect(rows[0]?.cells).toEqual([
      { column: "English", value: "missed" },
      { column: "Olahraga", value: "off" },
    ]);
    expect(skipped.map((s) => s.line)).toEqual([4, 8]); // weekly row, ambiguous date; empty future row is silent
  });

  it("rejects a CSV without a date column", () => {
    expect(() => parseNotionLog("Judul,English\nx,Penuh\n", "2026-11-20")).toThrow(/Tanggal/);
  });
});

describe("import SQL against D1", () => {
  beforeEach(async () => {
    await resetDb();
    await onboard();
  });

  async function run(sql: string[]) {
    await env.DB.batch(sql.map((s) => env.DB.prepare(s)));
  }

  it("imports check-ins and reviews, backdates routines, never overwrites app data", async () => {
    // Lower-case on purpose: names match case-insensitively.
    const english = await createRoutine({ name: "english" }, { now: new Date("2026-11-18T05:00:00Z") });
    const gym = await createRoutine({ name: "Gym" }); // created today
    const app = await call("PUT", "/checkins", { routine_id: english, date: "2026-11-19", value: "minimum", source: "app" });
    expect(app.status).toBe(200); // the app's value must survive the import

    const { rows } = parseNotionLog(EXPORT, "2026-11-20");
    const sql = buildImportStatements(rows, { map: { Olahraga: "Gym" }, now: new Date("2026-11-20T05:00:00Z") });
    await run(sql);
    await run(sql); // running twice changes nothing

    const checkins = await env.DB.prepare("SELECT date, routine_id, value FROM checkins ORDER BY date, routine_id").all();
    const byRoutine = (id: string) => checkins.results.filter((c) => c.routine_id === id).map((c) => `${c.date}:${c.value}`);
    expect(byRoutine(english)).toEqual(["2026-11-15:missed", "2026-11-16:full", "2026-11-17:full", "2026-11-19:minimum"]);
    expect(byRoutine(gym)).toEqual(["2026-11-15:off", "2026-11-16:minimum", "2026-11-17:full", "2026-11-19:full"]);

    const created = await env.DB.prepare("SELECT id, created_at FROM routines").all();
    expect(Object.fromEntries(created.results.map((r) => [r.id, r.created_at]))).toEqual({
      [english]: "2026-11-15T12:00:00.000Z",
      [gym]: "2026-11-15T12:00:00.000Z",
    });

    const reviews = await env.DB.prepare("SELECT date, mode, note FROM daily_reviews").all();
    expect(reviews.results).toEqual([{ date: "2026-11-16", mode: "normal", note: "Shipped it, finally\nEnergy 4/5" }]);

    // The imported days now count in /stats (D8 starts at created_at).
    // 15 missed, 16 full, 17 full, 18 nothing, 19 minimum; today not done yet → 3/5.
    const stats = await json<{ routines: { id: string; consistency_7: number | null }[] }>(call("GET", "/stats"));
    expect(stats.routines.find((r) => r.id === english)?.consistency_7).toBeCloseTo(0.6);
  });

  it("a column with no matching routine inserts nothing", async () => {
    await createRoutine({ name: "Read" });
    const { rows } = parseNotionLog(EXPORT, "2026-11-20");
    await run(buildImportStatements(rows));
    const n = await env.DB.prepare("SELECT count(*) AS n FROM checkins").first<{ n: number }>();
    expect(n?.n).toBe(0);
  });
});
