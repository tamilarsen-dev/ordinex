import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";

const timestamps = {
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
};

export const CHECKIN_VALUES = ["full", "minimum", "missed", "off"] as const;
export const CHECKIN_SOURCES = ["app", "notification", "review"] as const;
export const REVIEW_MODES = ["normal", "minimum", "off"] as const;
export const THEMES = ["system", "light", "dark"] as const;
export const NOTIFICATION_KINDS = ["routine", "checkin", "morning", "nudge"] as const;
export const NOTIFICATION_STATUSES = ["sent", "skipped_quiet", "skipped_cap", "failed"] as const;

export type CheckinValue = (typeof CHECKIN_VALUES)[number];

const inList = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(", "));

/** SPEC §4.2 settings — a single row with id = 1 (D5). */
export const settings = sqliteTable(
  "settings",
  {
    id: integer("id").primaryKey(),
    name: text("name").notNull(),
    timezone: text("timezone").notNull(),
    dayEnd: text("day_end").notNull().default("03:00"),
    identity: text("identity").notNull().default(""),
    checkinTime: text("checkin_time").notNull().default("21:30"),
    morningTime: text("morning_time").notNull().default("06:30"),
    quietStart: text("quiet_start").notNull().default("22:30"),
    quietEnd: text("quiet_end").notNull().default("06:00"),
    maxPushPerDay: integer("max_push_per_day"),
    bundleWindowMin: integer("bundle_window_min").notNull().default(15),
    theme: text("theme", { enum: THEMES }).notNull().default("system"),
    ...timestamps,
  },
  (t) => [check("settings_single_row", sql`${t.id} = 1`), check("settings_theme", sql`${t.theme} IN (${inList(THEMES)})`)],
);

/** SPEC §4.2 sessions — groups of routines shown in the check-in. */
export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  sort: integer("sort").notNull().default(0),
  ...timestamps,
});

/** SPEC §4.2 routines. Never hard-deleted: DELETE sets archived_at. */
export const routines = sqliteTable("routines", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  identity: text("identity").notNull().default(""),
  fullVersion: text("full_version").notNull(),
  minimumVersion: text("minimum_version").notNull(),
  afterWhat: text("after_what").notNull().default(""),
  time: text("time"),
  place: text("place").notNull().default(""),
  days: text("days").notNull().default("1111111"),
  color: text("color").notNull(),
  sessionId: text("session_id").references(() => sessions.id, { onDelete: "set null" }),
  sort: integer("sort").notNull().default(0),
  archivedAt: text("archived_at"),
  ...timestamps,
});

/** SPEC §4.2 plans — only one is active. */
export const plans = sqliteTable("plans", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  startDate: text("start_date").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  ...timestamps,
});

export const planWeeks = sqliteTable(
  "plan_weeks",
  {
    id: text("id").primaryKey(),
    planId: text("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    weekNo: integer("week_no").notNull(),
    title: text("title").notNull(),
    topics: text("topics", { mode: "json" }).$type<string[]>().notNull(),
    ...timestamps,
  },
  (t) => [unique("plan_weeks_plan_week").on(t.planId, t.weekNo)],
);

/** SPEC §4.2 checkins — one per routine per local day. */
export const checkins = sqliteTable(
  "checkins",
  {
    id: text("id").primaryKey(),
    date: text("date").notNull(),
    routineId: text("routine_id")
      .notNull()
      .references(() => routines.id),
    value: text("value", { enum: CHECKIN_VALUES }).notNull(),
    source: text("source", { enum: CHECKIN_SOURCES }).notNull(),
    ...timestamps,
  },
  (t) => [
    unique("checkins_date_routine").on(t.date, t.routineId),
    check("checkins_value", sql`${t.value} IN (${inList(CHECKIN_VALUES)})`),
    check("checkins_source", sql`${t.source} IN (${inList(CHECKIN_SOURCES)})`),
  ],
);

/** SPEC §4.2 daily_reviews — the evening check-in. */
export const dailyReviews = sqliteTable(
  "daily_reviews",
  {
    id: text("id").primaryKey(),
    date: text("date").notNull().unique(),
    mode: text("mode", { enum: REVIEW_MODES }).notNull(),
    sessionsDone: text("sessions_done", { mode: "json" }).$type<string[]>().notNull(),
    tomorrowTarget: text("tomorrow_target"),
    note: text("note"),
    ...timestamps,
  },
  (t) => [check("daily_reviews_mode", sql`${t.mode} IN (${inList(REVIEW_MODES)})`)],
);

/** SPEC §4.2 off_periods — inclusive [start_date, end_date]; end null = still off. */
export const offPeriods = sqliteTable("off_periods", {
  id: text("id").primaryKey(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date"),
  reason: text("reason"),
  ...timestamps,
});

/** SPEC §4.2 push_subscriptions — one row per device. */
export const pushSubscriptions = sqliteTable("push_subscriptions", {
  id: text("id").primaryKey(),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  deviceLabel: text("device_label").notNull(),
  lastOkAt: text("last_ok_at"),
  ...timestamps,
});

/** SPEC §4.2 notification_log — idempotency + audit. ref_id is "" for non-routine kinds (D2). */
export const notificationLog = sqliteTable(
  "notification_log",
  {
    id: text("id").primaryKey(),
    date: text("date").notNull(),
    kind: text("kind", { enum: NOTIFICATION_KINDS }).notNull(),
    refId: text("ref_id").notNull().default(""),
    sentAt: text("sent_at").notNull(),
    status: text("status", { enum: NOTIFICATION_STATUSES }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    unique("notification_log_dedupe").on(t.date, t.kind, t.refId),
    check("notification_log_kind", sql`${t.kind} IN (${inList(NOTIFICATION_KINDS)})`),
    check("notification_log_status", sql`${t.status} IN (${inList(NOTIFICATION_STATUSES)})`),
  ],
);

export type SettingsRow = typeof settings.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type RoutineRow = typeof routines.$inferSelect;
export type PlanRow = typeof plans.$inferSelect;
export type PlanWeekRow = typeof planWeeks.$inferSelect;
export type CheckinRow = typeof checkins.$inferSelect;
export type ReviewRow = typeof dailyReviews.$inferSelect;
export type OffPeriodRow = typeof offPeriods.$inferSelect;
