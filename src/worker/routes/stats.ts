import { Hono } from "hono";
import { statsQuery } from "../../shared/api";
import { getDb } from "../db/client";
import type { Deps } from "../deps";
import { requireDay } from "../domain/day";
import { buildStats } from "../domain/stats";
import type { AppEnv } from "../env";
import { validate } from "../validate";

export function statsRoutes(deps: Deps) {
  return new Hono<AppEnv>().get("/", validate("query", statsQuery), async (c) => {
    const day = await requireDay(c, deps);
    if (day instanceof Response) return day;
    return c.json(await buildStats(getDb(c.env), day.settings, day.today, c.req.valid("query").days));
  });
}
