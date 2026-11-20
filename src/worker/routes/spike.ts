import { zValidator } from "@hono/zod-validator";
import { desc } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { ulid } from "../../shared/ulid";
import { getDb } from "../db/client";
import { spikeActions } from "../db/schema";
import type { AppEnv } from "../env";

/** S1 only: proves "notification action → D1". Replaced by PUT /api/checkins in S2. */
export const spikeActionInput = z.object({ action: z.enum(["full", "minimum"]) });

export function spikeRoutes() {
  return new Hono<AppEnv>()
    .post("/actions", zValidator("json", spikeActionInput), async (c) => {
      const row = { id: ulid(), action: c.req.valid("json").action, createdAt: new Date().toISOString() };
      await getDb(c.env).insert(spikeActions).values(row);
      return c.json({ id: row.id, created_at: row.createdAt }, 201);
    })
    .get("/actions", async (c) => {
      const rows = await getDb(c.env).select().from(spikeActions).orderBy(desc(spikeActions.id)).limit(10);
      return c.json(rows.map((r) => ({ id: r.id, action: r.action, created_at: r.createdAt })));
    });
}
