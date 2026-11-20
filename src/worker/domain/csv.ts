/** RFC 4180 CSV: quote fields with `,` `"` CR or LF, double inner quotes, CRLF line ends, null → empty. */
export function toCsv(rows: (string | number | null)[][]): string {
  return rows.map((row) => row.map(field).join(",") + "\r\n").join("");
}

function field(v: string | number | null): string {
  if (v === null) return "";
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
