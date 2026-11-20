const SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "1111100" → "Weekdays". The mask is Mon..Sun. */
export function daysLabel(days: string): string {
  if (days === "1111111") return "Every day";
  if (days === "1111100") return "Weekdays";
  if (days === "0000011") return "Weekends";
  const names = SHORT.filter((_, i) => days[i] === "1");
  return names.length ? names.join(", ") : "No days";
}

export const DAY_SHORT = SHORT;
