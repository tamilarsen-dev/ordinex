import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { settingsPatch } from "../../shared/api";
import { getDb } from "../db/client";
import { settings, type SettingsRow } from "../db/schema";
import type { Deps } from "../deps";
import { loadSettings } from "../domain/day";
import type { AppEnv } from "../env";
import { camel, snake } from "../json";
import { validate } from "../validate";

export function settingsJson(row: SettingsRow) {
  const json: Partial<ReturnType<typeof snake<SettingsRow>>> = snake(row);
  delete json.id;
  return json as Omit<ReturnType<typeof snake<SettingsRow>>, "id">;
}

export function meRoutes() {
  return new Hono<AppEnv>().get("/", async (c) => {
    const row = await loadSettings(getDb(c.env));
    return c.json({ onboarded: !!row, settings: row ? settingsJson(row) : null });
  });
}

export function settingsRoutes(deps: Deps) {
  return new Hono<AppEnv>().patch("/", validate("json", settingsPatch), async (c) => {
    const input = c.req.valid("json");
    const db = getDb(c.env);
    const now = deps.now().toISOString();
    const existing = await loadSettings(db);

    if (!existing) {
      // D5: the row is created by the first PATCH, which must name the owner and their timezone.
      if (!input.name || !input.timezone) return c.json({ error: "settings_incomplete" }, 422);
      const [row] = await db
        .insert(settings)
        .values({ ...camel(input), id: 1, name: input.name, timezone: input.timezone, createdAt: now, updatedAt: now })
        // Two first PATCHes racing: the second one updates the row the first just created.
        .onConflictDoUpdate({ target: settings.id, set: { ...camel(input), updatedAt: now } })
        .returning();
      return c.json(settingsJson(row!));
    }

    const [row] = await db
      .update(settings)
      .set({ ...camel(input), updatedAt: now })
      .where(eq(settings.id, 1))
      .returning();
    return c.json(settingsJson(row!));
  });
}
