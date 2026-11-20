import { env } from "cloudflare:workers";
import { getDb } from "../../src/worker/db/client";
import * as t from "../../src/worker/db/schema";

/** Deletes every row, children before parents. */
export async function resetDb() {
  const db = getDb(env);
  await db.delete(t.notificationLog);
  await db.delete(t.checkins);
  await db.delete(t.dailyReviews);
  await db.delete(t.offPeriods);
  await db.delete(t.planWeeks);
  await db.delete(t.plans);
  await db.delete(t.routines);
  await db.delete(t.sessions);
  await db.delete(t.settings);
  await db.delete(t.pushSubscriptions);
}
