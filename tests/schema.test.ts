import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../src/worker/db/client";
import { checkins, notificationLog, planWeeks, plans, routines, sessions, settings } from "../src/worker/db/schema";
import { resetDb } from "./helpers/db";

const db = getDb(env);
const ts = { createdAt: "2026-11-20T00:00:00.000Z", updatedAt: "2026-11-20T00:00:00.000Z" };

async function routine(id = "R1", sessionId: string | null = null) {
  await db.insert(routines).values({
    id,
    name: "Read",
    identity: "",
    fullVersion: "20 pages",
    minimumVersion: "1 page",
    afterWhat: "",
    time: null,
    place: "",
    days: "1111111",
    color: "#2F80ED",
    sessionId,
    sort: 0,
    ...ts,
  });
}

beforeEach(resetDb);

describe("schema constraints", () => {
  it("second checkin for same date+routine violates UNIQUE", async () => {
    await routine();
    const row = { date: "2026-11-20", routineId: "R1", value: "full", source: "app", ...ts } as const;
    await db.insert(checkins).values({ id: "C1", ...row });
    await expect(db.insert(checkins).values({ id: "C2", ...row })).rejects.toThrow();
  });

  it("notification_log rejects a second ('2026-11-20','checkin','') row", async () => {
    const row = { date: "2026-11-20", kind: "checkin", sentAt: ts.createdAt, status: "sent", createdAt: ts.createdAt } as const;
    await db.insert(notificationLog).values({ id: "N1", ...row });
    await expect(db.insert(notificationLog).values({ id: "N2", ...row })).rejects.toThrow();
  });

  it("checkins.value 'maybe' violates CHECK", async () => {
    await routine();
    await expect(
      db.insert(checkins).values({
        id: "C1",
        date: "2026-11-20",
        routineId: "R1",
        value: "maybe" as "full",
        source: "app",
        ...ts,
      }),
    ).rejects.toThrow();
  });

  it("settings rejects id 2", async () => {
    await expect(db.insert(settings).values({ id: 2, name: "Tester", timezone: "Asia/Jakarta", ...ts })).rejects.toThrow();
  });

  it("deleting a session sets routines.session_id to null", async () => {
    await db.insert(sessions).values({ id: "S1", name: "Main", sort: 0, ...ts });
    await routine("R1", "S1");
    await db.delete(sessions).where(eq(sessions.id, "S1"));
    const [r] = await db.select().from(routines);
    expect(r?.sessionId).toBeNull();
  });

  it("deleting a plan deletes its weeks", async () => {
    await db.insert(plans).values({ id: "P1", name: "Prep", startDate: "2026-11-16", active: true, ...ts });
    await db.insert(planWeeks).values({ id: "W1", planId: "P1", weekNo: 1, title: "Git", topics: ["rebase"], ...ts });
    await db.delete(plans).where(eq(plans.id, "P1"));
    expect(await db.select().from(planWeeks)).toEqual([]);
  });
});
