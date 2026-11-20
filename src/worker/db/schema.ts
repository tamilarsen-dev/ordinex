import { sql } from "drizzle-orm";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";

const timestamps = {
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
};

/** SPEC §4.2 push_subscriptions — one row per device. */
export const pushSubscriptions = sqliteTable("push_subscriptions", {
  id: text("id").primaryKey(),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  deviceLabel: text("device_label").notNull(),
  lastOkAt: text("last_ok_at"),
  ...timestamps,
});

/** S1 only: records notification action taps. Dropped in S2. */
export const spikeActions = sqliteTable("spike_actions", {
  id: text("id").primaryKey(),
  action: text("action", { enum: ["full", "minimum"] }).notNull(),
  createdAt: text("created_at").notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
});
