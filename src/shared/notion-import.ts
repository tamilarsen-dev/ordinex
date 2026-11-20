// Turns a Notion "Log" CSV export into SQL for `wrangler d1 execute` (D26).
// Pure functions only: the CLI lives in scripts/import-notion.ts.
import { ulid } from "./ulid.ts";

/** Notion select labels → check-in values. Keys are compared lowercased. */
export const VALUE_MAP: Record<string, "full" | "minimum" | "missed" | "off"> = {
  penuh: "full",
  full: "full",
  minimum: "minimum",
  lewat: "missed",
  missed: "missed",
  libur: "off",
  off: "off",
};

/** Columns that are never routines. Compared lowercased. */
const META_COLUMNS = new Set(["judul", "name", "tanggal", "date", "jenis", "berhasil", "energi"]);

export type ImportRow = {
  date: string;
  cells: { column: string; value: "full" | "minimum" | "missed" | "off" }[];
  note: string | null;
};

export type ParseResult = {
  rows: ImportRow[];
  routineColumns: string[];
  skipped: { line: number; reason: string }[];
};

/** RFC 4180 parser: quoted fields, doubled quotes, CRLF or LF, leading BOM. */
export function parseCsv(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTHS_ID = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september", "oktober", "november", "desember"];

function monthIndex(name: string): number {
  const n = name.toLowerCase();
  const i = MONTHS.findIndex((m) => m === n || m.slice(0, 3) === n);
  if (i >= 0) return i;
  return MONTHS_ID.findIndex((m) => m === n || m.slice(0, 3) === n);
}

function iso(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/**
 * Accepts the formats Notion writes in CSV exports: `2026-11-15`, `November 15, 2026`,
 * `15 November 2026`, `2026/11/15`, optionally followed by a time or an `→` range end.
 * Ambiguous `11/15/2026` is rejected rather than guessed.
 */
export function parseNotionDate(raw: string): string | null {
  const s = (raw.split("→")[0] ?? "").trim();
  const ymd = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
  if (ymd) return iso(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
  const mdy = /^([A-Za-z]+)\.? (\d{1,2}),? (\d{4})/.exec(s);
  if (mdy) return named(mdy[3], mdy[1], mdy[2]);
  const dmy = /^(\d{1,2}) ([A-Za-z]+)\.? (\d{4})/.exec(s);
  if (dmy) return named(dmy[3], dmy[2], dmy[1]);
  return null;
}

function named(year = "", month = "", day = ""): string | null {
  const m = monthIndex(month);
  return m < 0 ? null : iso(Number(year), m, Number(day));
}

/**
 * Reads the Log export. A routine column is any non-meta column whose filled cells are all
 * Notion select labels from VALUE_MAP. Rows whose `Jenis` is set and not daily are skipped,
 * as are rows with nothing filled in (Notion rows created ahead of time).
 */
export function parseNotionLog(text: string, today: string): ParseResult {
  const table = parseCsv(text);
  const first = table[0];
  if (!first) throw new Error("The CSV is empty.");
  const header = first.map((h) => h.trim());
  const body = table.slice(1);
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h.toLowerCase()));

  const dateCol = col("tanggal", "date");
  if (dateCol < 0) throw new Error('No "Tanggal" or "Date" column in the CSV header.');
  const kindCol = col("jenis");
  const noteCol = col("berhasil");
  const energyCol = col("energi");

  const routineIdx = header
    .map((h, i) => ({ h, i }))
    .filter(({ h, i }) => {
      if (META_COLUMNS.has(h.toLowerCase())) return false;
      const filled = body.map((r) => (r[i] ?? "").trim()).filter((v) => v !== "");
      return filled.length > 0 && filled.every((v) => v.toLowerCase() in VALUE_MAP);
    });

  const rows: ImportRow[] = [];
  const skipped: ParseResult["skipped"] = [];
  const seen = new Set<string>();
  body.forEach((r, n) => {
    const line = n + 2;
    const kind = kindCol >= 0 ? (r[kindCol] ?? "").trim().toLowerCase() : "";
    if (kind && kind !== "harian" && kind !== "daily") return skipped.push({ line, reason: `Jenis "${r[kindCol]}" is not a daily row` });

    const cells = routineIdx
      .map(({ h, i }) => ({ column: h, label: (r[i] ?? "").trim().toLowerCase() }))
      .flatMap((c) => {
        const value = VALUE_MAP[c.label];
        return value ? [{ column: c.column, value }] : [];
      });
    const berhasil = noteCol >= 0 ? (r[noteCol] ?? "").trim() : "";
    const energy = energyCol >= 0 ? (r[energyCol] ?? "").trim() : "";
    if (cells.length === 0 && !berhasil && !energy) return; // empty row, nothing to report

    const date = parseNotionDate(r[dateCol] ?? "");
    if (!date) return skipped.push({ line, reason: `cannot read date "${r[dateCol] ?? ""}"` });
    if (date > today) return skipped.push({ line, reason: `${date} is in the future` });
    if (seen.has(date)) return skipped.push({ line, reason: `${date} appears twice; the first row wins` });
    seen.add(date);

    const parts = [berhasil, energy ? `Energy ${energy}/5` : ""].filter(Boolean);
    rows.push({ date, cells, note: parts.length ? parts.join("\n") : null });
  });

  rows.sort((a, b) => a.date.localeCompare(b.date));
  return { rows, routineColumns: routineIdx.map(({ h }) => h), skipped };
}

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

/**
 * SQL that never overwrites app data: check-ins and reviews use ON CONFLICT DO NOTHING.
 * Routines are found by name (case-insensitive, `map` renames a column first); a column with
 * no matching routine inserts nothing. Each matched routine's created_at moves back to noon UTC
 * of its earliest imported date, so D8 counts those days.
 */
export function buildImportStatements(rows: ImportRow[], opts: ImportOpts = {}): string[] {
  const now = (opts.now ?? new Date()).toISOString();
  const nowMs = Date.parse(now);
  const name = (column: string) => opts.map?.[column] ?? column;
  const routine = (column: string) => `(SELECT id FROM routines WHERE lower(name) = lower(${q(name(column))}) ORDER BY archived_at IS NOT NULL, created_at LIMIT 1)`;
  const out: string[] = [];

  const earliest = new Map<string, string>();
  for (const row of rows) for (const c of row.cells) if (!earliest.has(c.column)) earliest.set(c.column, row.date);
  for (const [column, date] of earliest) {
    const stamp = `${date}T12:00:00.000Z`;
    out.push(`UPDATE routines SET created_at = ${q(stamp)} WHERE id = ${routine(column)} AND created_at > ${q(stamp)};`);
  }

  for (const row of rows) {
    for (const c of row.cells) {
      out.push(
        `INSERT INTO checkins (id, date, routine_id, value, source, created_at, updated_at) ` +
          `SELECT ${q(ulid(nowMs))}, ${q(row.date)}, id, ${q(c.value)}, 'app', ${q(now)}, ${q(now)} FROM routines WHERE id = ${routine(c.column)} ` +
          `ON CONFLICT (date, routine_id) DO NOTHING;`,
      );
    }
    if (row.note !== null) {
      const allOff = row.cells.length > 0 && row.cells.every((c) => c.value === "off");
      out.push(
        `INSERT INTO daily_reviews (id, date, mode, sessions_done, tomorrow_target, note, created_at, updated_at) ` +
          `VALUES (${q(ulid(nowMs))}, ${q(row.date)}, ${q(allOff ? "off" : "normal")}, '[]', NULL, ${q(row.note)}, ${q(now)}, ${q(now)}) ` +
          `ON CONFLICT (date) DO NOTHING;`,
      );
    }
  }
  return out;
}

export type ImportOpts = { map?: Record<string, string>; now?: Date };

/** The statements as one file for `wrangler d1 execute --file`. */
export function buildImportSql(rows: ImportRow[], opts: ImportOpts = {}): string {
  const header = `-- ORDINEX import from a Notion Log export, generated ${(opts.now ?? new Date()).toISOString()}`;
  return [header, ...buildImportStatements(rows, opts)].join("\n") + "\n";
}
