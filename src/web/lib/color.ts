const INK = "#14201A";
const WHITE = "#FFFFFF";

/** WCAG relative luminance of a #RRGGBB colour. */
function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG contrast ratio between two colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Text colour for a filled routine pill: white or ink, whichever contrasts more.
 * Pill text is 15–17 px, which WCAG treats as normal text (4.5:1), not large text.
 */
export function readableOn(hex: string): string {
  return contrastRatio(hex, WHITE) >= contrastRatio(hex, INK) ? WHITE : INK;
}

/** The same colour with an alpha channel, e.g. for a soft fill. */
export function withAlpha(hex: string, alpha: number): string {
  return `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0")}`;
}

/** Routine colour choices offered in the form. Each reaches 4.5:1 with white or ink text. */
export const ROUTINE_COLORS = ["#1971C2", "#08805F", "#E8590C", "#C2255C", "#7048E8", "#0B7285", "#E0A100", "#495057"];
