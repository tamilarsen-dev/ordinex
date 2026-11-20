import type { PlanInput } from "../../shared/api";
import type { Plan } from "./types";

/** Topics are edited as one comma-separated line per week. */
export type WeekDraft = { title: string; topics: string };
export type PlanDraft = { name: string; start_date: string; weeks: WeekDraft[] };

export const emptyWeek = (): WeekDraft => ({ title: "", topics: "" });

export function topicsFromText(text: string): string[] {
  return text
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export const topicsToText = (topics: string[]) => topics.join(", ");

export function planToDraft(plan: Plan): PlanDraft {
  return {
    name: plan.name,
    start_date: plan.start_date,
    weeks: [...plan.weeks].sort((a, b) => a.week_no - b.week_no).map((w) => ({ title: w.title, topics: topicsToText(w.topics) })),
  };
}

/** Weeks are numbered by their position, so removing one renumbers the rest. */
export function planToInput(draft: PlanDraft): PlanInput {
  return {
    name: draft.name.trim(),
    start_date: draft.start_date,
    weeks: draft.weeks.map((w, i) => ({ week_no: i + 1, title: w.title.trim(), topics: topicsFromText(w.topics) })),
  };
}

/** The plan week a local date falls in, or null outside the plan. Same rule as the server: week 1 starts on start_date. */
export function weekOf(plan: Pick<Plan, "start_date" | "weeks"> | null | undefined, date: string): number | null {
  if (!plan) return null;
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${plan.start_date}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return null;
  const no = Math.floor(days / 7) + 1;
  return plan.weeks.some((w) => w.week_no === no) ? no : null;
}
