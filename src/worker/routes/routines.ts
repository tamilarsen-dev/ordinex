import { and, asc, eq, isNull, max } from "drizzle-orm";
import { Hono } from "hono";
import { routineInput, routinePatch } from "../../shared/api";
import { ulid } from "../../shared/ulid";
import { getDb, type Db } from "../db/client";
import { routines, sessions } from "../db/schema";
import type { Deps } from "../deps";
import type { AppEnv } from "../env";
import { camel, snake } from "../json";
import { validate } from "../validate";

async function sessionExists(db: Db, id: string | null | undefined): Promise<boolean> {
  if (id == null) return true;
  return (await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.id, id)).limit(1)).length > 0;
}

export function routineRoutes(deps: Deps) {
  return new Hono<AppEnv>()
    .get("/", async (c) => {
      const all = c.req.query("include_archived") === "1";
      const rows = await getDb(c.env)
        .select()
        .from(routines)
        .where(all ? undefined : isNull(routines.archivedAt))
        .orderBy(asc(routines.sort), asc(routines.id));
      return c.json(rows.map(snake));
    })

    .post("/", validate("json", routineInput), async (c) => {
      const input = c.req.valid("json");
      const db = getDb(c.env);
      if (!(await sessionExists(db, input.session_id))) return c.json({ error: "unknown_session" }, 422);
      const now = deps.now().toISOString();
      let sort = input.sort;
      if (sort === undefined) {
        const [r] = await db.select({ m: max(routines.sort) }).from(routines);
        sort = r?.m == null ? 0 : r.m + 1;
      }
      const [row] = await db
        .insert(routines)
        .values({
          id: ulid(),
          name: input.name,
          identity: input.identity,
          fullVersion: input.full_version,
          minimumVersion: input.minimum_version,
          afterWhat: input.after_what,
          time: input.time,
          place: input.place,
          days: input.days,
          color: input.color,
          sessionId: input.session_id,
          sort,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return c.json(snake(row!), 201);
    })

    .patch("/:id", validate("json", routinePatch), async (c) => {
      const input = c.req.valid("json");
      const db = getDb(c.env);
      if (!(await sessionExists(db, input.session_id))) return c.json({ error: "unknown_session" }, 422);
      const [row] = await db
        .update(routines)
        .set({ ...camel(input), updatedAt: deps.now().toISOString() })
        .where(eq(routines.id, c.req.param("id")))
        .returning();
      return row ? c.json(snake(row)) : c.json({ error: "not_found" }, 404);
    })

    .delete("/:id", async (c) => {
      // Archive, never hard-delete: check-ins keep pointing at the routine.
      const db = getDb(c.env);
      const id = c.req.param("id");
      const now = deps.now().toISOString();
      await db
        .update(routines)
        .set({ archivedAt: now, updatedAt: now })
        .where(and(eq(routines.id, id), isNull(routines.archivedAt)));
      const exists = await db.select({ id: routines.id }).from(routines).where(eq(routines.id, id)).limit(1);
      return exists.length ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
    });
}
