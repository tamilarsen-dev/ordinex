/** Shapes of API responses the web app reads (snake_case, as the Worker sends them). */

import type { Theme } from "./theme";

export type CheckinValue = "full" | "minimum" | "missed" | "off";

export type Settings = {
  name: string;
  timezone: string;
  day_end: string;
  identity: string;
  checkin_time: string;
  morning_time: string;
  quiet_start: string;
  quiet_end: string;
  max_push_per_day: number | null;
  bundle_window_min: number;
  theme: Theme;
  created_at: string;
  updated_at: string;
};

export type Me = { onboarded: boolean; settings: Settings | null };

export type Session = { id: string; name: string; sort: number };

export type Routine = {
  id: string;
  name: string;
  identity: string;
  full_version: string;
  minimum_version: string;
  after_what: string;
  time: string | null;
  place: string;
  days: string;
  color: string;
  session_id: string | null;
  sort: number;
  archived_at: string | null;
};

export type PlanWeek = { week_no: number; title: string; topics: string[] };

export type Plan = {
  id: string;
  name: string;
  start_date: string;
  weeks: PlanWeek[];
  current_week: number | null;
  current: PlanWeek | null;
};

export type TodayRoutine = Routine & { checkin: CheckinValue | null };

export type Today = {
  date: string;
  time: string;
  weekday: number;
  name: string;
  identity: string;
  is_off: boolean;
  checkin_open: boolean;
  review_done: boolean;
  /** Today's saved evening review (D21), or null. */
  review: { mode: "normal" | "minimum" | "off"; sessions_done: string[]; tomorrow_target: string | null; note: string | null } | null;
  tomorrow_target: string | null;
  plan_week: PlanWeek | null;
  minimum_text: string;
  missed_yesterday: string[];
  sessions: Session[];
  routines: TodayRoutine[];
};

export type Device = { id: string; endpoint: string; device_label: string; last_ok_at: string | null; created_at: string };

export type OffPeriod = { id: string; start_date: string; end_date: string | null; reason: string | null };

export type StatCell = { date: string; scheduled: boolean; off: boolean; value: CheckinValue | null };

export type StatRoutine = {
  id: string;
  name: string;
  color: string;
  archived: boolean;
  cells: StatCell[];
  consistency_7: number | null;
  consistency_28: number | null;
};

export type LogDay = {
  date: string;
  off: boolean;
  review: { mode: "normal" | "minimum" | "off"; sessions_done: string[]; tomorrow_target: string | null; note: string | null } | null;
};

export type Stats = {
  from: string;
  to: string;
  routines: StatRoutine[];
  days: LogDay[];
  reviews: { done: number; total: number };
};

export type ReminderLog = {
  date: string;
  kind: "routine" | "checkin" | "morning" | "nudge";
  routine: string | null;
  sent_at: string;
  status: "sent" | "skipped_quiet" | "skipped_cap" | "failed";
};
