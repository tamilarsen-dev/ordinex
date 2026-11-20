import { z } from "zod";
import { isValidTimeZone } from "./time";

/** API request schemas (SPEC §7). Shared with the web app. */

export const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Expected HH:MM");

export const localDateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "Not a real date");

export const timeZone = z.string().refine(isValidTimeZone, "Unknown time zone");
export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Expected #RRGGBB");
export const weekDays = z.string().regex(/^[01]{7}$/, "Expected 7 digits of 0/1, Mon..Sun");

const shortText = (max: number) => z.string().trim().max(max);

export const settingsPatch = z
  .object({
    name: shortText(60).min(1),
    timezone: timeZone,
    day_end: hhmm,
    identity: shortText(200),
    checkin_time: hhmm,
    morning_time: hhmm,
    quiet_start: hhmm,
    quiet_end: hhmm,
    max_push_per_day: z.number().int().min(0).max(100).nullable(),
    bundle_window_min: z.number().int().min(0).max(120),
    theme: z.enum(["system", "light", "dark"]),
  })
  .partial()
  .strict();
export type SettingsPatch = z.infer<typeof settingsPatch>;

export const sessionInput = z.object({ name: shortText(60).min(1), sort: z.number().int().min(0).optional() }).strict();
export const sessionPatch = sessionInput.partial().strict();

export const routineInput = z
  .object({
    name: shortText(60).min(1),
    identity: shortText(200).default(""),
    full_version: shortText(200).min(1),
    minimum_version: shortText(200).min(1),
    after_what: shortText(200).default(""),
    time: hhmm.nullable().default(null),
    place: shortText(200).default(""),
    days: weekDays.default("1111111"),
    color: hexColor,
    session_id: z.string().min(1).nullable().default(null),
    sort: z.number().int().min(0).optional(),
  })
  .strict();
export type RoutineInput = z.infer<typeof routineInput>;

export const routinePatch = z
  .object({
    name: shortText(60).min(1),
    identity: shortText(200),
    full_version: shortText(200).min(1),
    minimum_version: shortText(200).min(1),
    after_what: shortText(200),
    time: hhmm.nullable(),
    place: shortText(200),
    days: weekDays,
    color: hexColor,
    session_id: z.string().min(1).nullable(),
    sort: z.number().int().min(0),
  })
  .partial()
  .strict();

export const planInput = z
  .object({
    name: shortText(120).min(1),
    start_date: localDateStr,
    weeks: z
      .array(
        z
          .object({
            week_no: z.number().int().min(1).max(104),
            title: shortText(120).min(1),
            topics: z.array(shortText(80).min(1)).max(20),
          })
          .strict(),
      )
      .max(104)
      .refine((weeks) => new Set(weeks.map((w) => w.week_no)).size === weeks.length, "week_no must be unique"),
  })
  .strict();
export type PlanInput = z.infer<typeof planInput>;

export const checkinValue = z.enum(["full", "minimum", "missed", "off"]);
export const checkinInput = z
  .object({
    routine_id: z.string().min(1),
    /** Optional: the server's today when omitted (SPEC §7, D9). */
    date: localDateStr.optional(),
    value: checkinValue,
    source: z.enum(["app", "notification", "review"]),
  })
  .strict();
export type CheckinInput = z.infer<typeof checkinInput>;

export const pushTestInput = z.object({ routine_id: z.string().min(1).optional() }).strict();

export const offInput = z.object({ reason: shortText(200).nullable().optional() }).strict();

export const reviewInput = z
  .object({
    mode: z.enum(["normal", "minimum", "off"]),
    sessions_done: z.array(z.string().min(1)).max(50),
    tomorrow_target: shortText(200).nullable().optional(),
    note: shortText(2000).nullable().optional(),
  })
  .strict();
export type ReviewInput = z.infer<typeof reviewInput>;

export const dateParam = z.object({ date: localDateStr });

export const statsQuery = z.object({ days: z.coerce.number().int().min(1).max(366).default(90) });
