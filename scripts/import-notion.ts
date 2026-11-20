// Converts a Notion "Log" CSV export into SQL for D1 (D26).
// Run: npm run import:notion -- <export.csv> [--map "Notion column=App routine"]... [--today YYYY-MM-DD] [--out file.sql]
// Then: npx wrangler d1 execute ordinex --local --file <file.sql>   (check in `npm run dev`)
//       npx wrangler d1 execute ordinex --remote --file <file.sql>
import { readFileSync, writeFileSync } from "node:fs";
import { buildImportSql, parseNotionLog } from "../src/shared/notion-import.ts";

const args = process.argv.slice(2);
const map: Record<string, string> = {};
let file: string | undefined;
let out = "notion-import.sql";
let today = new Date().toISOString().slice(0, 10);

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--map") {
    const [from, to] = (args[++i] ?? "").split("=");
    if (!from || !to) fail('--map needs "Notion column=App routine"');
    map[from.trim()] = to.trim();
  } else if (a === "--today") today = args[++i] ?? fail("--today needs a date");
  else if (a === "--out") out = args[++i] ?? fail("--out needs a file name");
  else if (!file) file = a;
  else fail(`Unexpected argument: ${a}`);
}
if (!file) fail("Usage: npm run import:notion -- <export.csv> [--map \"Column=Routine\"] [--today YYYY-MM-DD] [--out file.sql]");

const { rows, routineColumns, skipped } = parseNotionLog(readFileSync(file, "utf8"), today);
writeFileSync(out, buildImportSql(rows, { map }));

const checkins = rows.reduce((n, r) => n + r.cells.length, 0);
const reviews = rows.filter((r) => r.note !== null).length;
console.log(`Routine columns: ${routineColumns.map((c) => (map[c] ? `${c} → ${map[c]}` : c)).join(", ") || "(none)"}`);
console.log(`Days: ${rows.length} (${rows[0]?.date ?? "-"} … ${rows.at(-1)?.date ?? "-"}), check-ins: ${checkins}, reviews: ${reviews}`);
for (const s of skipped) console.log(`Skipped line ${s.line}: ${s.reason}`);
console.log(`\nWrote ${out}. A column whose name matches no routine in the app imports nothing: rename it with --map.`);
console.log(`Try it locally first:  npx wrangler d1 execute ordinex --local --file ${out}`);
console.log(`Then for real:         npx wrangler d1 execute ordinex --remote --file ${out}`);

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}
