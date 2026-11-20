import { asc, eq, max } from "drizzle-orm";
import { Hono } from "hono";
import { sessionInput, sessionPatch } from "../../shared/api";
import { ulid } from "../../shared/ulid";
import { getDb } from "../db/client";
import { sessions } from "../db/schema";
import type { Deps } from "../deps";
import type { AppEnv } from "../env";
import { camel, snake } from "../json";
import { validate } from "../validate";

export function sessionRoutes(deps: Deps) {
  return new Hono<AppEnv>()
    .get("/", async (c) => {
      const rows = await getDb(c.env).select().from(sessions).orderBy(asc(sessions.sort), asc(sessions.id));
      return c.json(rows.map(snake));
    })

    .post("/", validate("json", sessionInput), async (c) => {
      const input = c.req.valid("json");
      const db = getDb(c.env);
      const now = deps.now().toISOString();
      const sort = input.sort ?? (await nextSort(db));
      const [row] = await db
        .insert(sessions)
        .values({ id: ulid(), name: input.name, sort, createdAt: now, updatedAt: now })
        .returning();
      return c.json(snake(row!), 201);
    })

    .patch("/:id", validate("json", sessionPatch), async (c) => {
      const [row] = await getDb(c.env)
        .update(sessions)
        .set({ ...camel(c.req.valid("json")), updatedAt: deps.now().toISOString() })
        .where(eq(sessions.id, c.req.param("id")))
        .returning();
      return row ? c.json(snake(row)) : c.json({ error: "not_found" }, 404);
    })

    .delete("/:id", async (c) => {
      // routines.session_id is ON DELETE SET NULL.
      const rows = await getDb(c.env).delete(sessions).where(eq(sessions.id, c.req.param("id"))).returning();
      return rows.length ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
    });
}

async function nextSort(db: ReturnType<typeof getDb>): Promise<number> {
  const [r] = await db.select({ m: max(sessions.sort) }).from(sessions);
  return r?.m == null ? 0 : r.m + 1;
}
