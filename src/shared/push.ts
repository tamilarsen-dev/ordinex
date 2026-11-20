import { z } from "zod";

/** Body of POST /api/push/subscriptions: `PushSubscription.toJSON()` plus a device label. */
export const subscriptionInput = z.object({
  endpoint: z.url({ protocol: /^https$/ }),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
  device_label: z.string().trim().min(1).max(60),
});
export type SubscriptionInput = z.infer<typeof subscriptionInput>;

export const unsubscribeInput = z.object({ endpoint: z.url() });

export const notificationAction = z.enum(["full", "minimum", "open"]);
export type NotificationAction = z.infer<typeof notificationAction>;

/** What the Worker sends and the service worker shows. */
export const pushPayload = z.object({
  title: z.string(),
  body: z.string(),
  tag: z.string().optional(),
  actions: z.array(z.object({ action: notificationAction, title: z.string() })).default([]),
  url: z.string().default("/"),
  /** Set on routine pushes: what a Full/Minimum tap checks in (D12). */
  checkin: z.object({ routine_id: z.string(), date: z.string() }).optional(),
});
export type PushPayload = z.input<typeof pushPayload>;
