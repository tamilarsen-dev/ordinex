/** Text colour that stays readable on a routine's colour (WCAG relative luminance). */
export function readableOn(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  // Pill labels are large and bold, so WCAG's large-text minimum (3:1) applies; prefer white when it passes.
  const vsWhite = 1.05 / (lum + 0.05);
  return vsWhite >= 3 ? "#FFFFFF" : "#14201A";
}

/** The same colour with an alpha channel, e.g. for a soft fill. */
export function withAlpha(hex: string, alpha: number): string {
  return `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0")}`;
}

/** Routine colour choices offered in the form. */
export const ROUTINE_COLORS = ["#2F80ED", "#08805F", "#E8590C", "#C2255C", "#7048E8", "#0C8599", "#E0A100", "#495057"];
