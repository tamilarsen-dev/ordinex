import type { SettingsPatch } from "../../shared/api";
import type { Settings } from "./types";

/** The fields the Settings form edits as one draft (theme saves on its own). */
export type SettingsDraft = Pick<
  Settings,
  | "name"
  | "timezone"
  | "identity"
  | "day_end"
  | "checkin_time"
  | "morning_time"
  | "quiet_start"
  | "quiet_end"
  | "max_push_per_day"
  | "bundle_window_min"
>;

export const SETTINGS_FIELDS = [
  "name",
  "timezone",
  "identity",
  "day_end",
  "checkin_time",
  "morning_time",
  "quiet_start",
  "quiet_end",
  "max_push_per_day",
  "bundle_window_min",
] as const satisfies readonly (keyof SettingsDraft)[];

/** Only the fields that differ from the saved row, with text trimmed. */
export function changedSettings(saved: SettingsDraft, draft: SettingsDraft): SettingsPatch {
  const patch: Record<string, unknown> = {};
  for (const key of SETTINGS_FIELDS) {
    const raw = draft[key];
    const value = typeof raw === "string" ? raw.trim() : raw;
    if (value !== saved[key]) patch[key] = value;
  }
  return patch as SettingsPatch;
}

/** The daily push cap field: empty means no cap. */
export function capFromText(text: string): number | null {
  const t = text.trim();
  return t === "" ? null : Number(t);
}
