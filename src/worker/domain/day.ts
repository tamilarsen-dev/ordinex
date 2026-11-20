import type { Context } from "hono";
import { localClock, localDate } from "../../shared/time";
import { getDb, type Db } from "../db/client";
import { settings, type SettingsRow } from "../db/schema";
import type { Deps } from "../deps";
import type { AppEnv } from "../env";

export type DayContext = {
  settings: SettingsRow;
  /** Logical local day (SPEC §4.1), "YYYY-MM-DD". */
  today: string;
  /** Local wall-clock time, "HH:MM". */
  time: string;
};

export async function loadSettings(db: Db): Promise<SettingsRow | undefined> {
  return (await db.select().from(settings).limit(1))[0];
}

export async function loadDay(db: Db, now: Date): Promise<DayContext | null> {
  const row = await loadSettings(db);
  if (!row) return null;
  return {
    settings: row,
    today: localDate(now, row.timezone, row.dayEnd),
    time: localClock(now, row.timezone).time,
  };
}

/** The day context, or a 409 response before onboarding. Never uses the client's clock. */
export async function requireDay(c: Context<AppEnv>, deps: Deps): Promise<DayContext | Response> {
  const day = await loadDay(getDb(c.env), deps.now());
  return day ?? c.json({ error: "not_onboarded" }, 409);
}
