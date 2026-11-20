/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";
import { pushPayload } from "../shared/push";
import { recordCheckin, type CheckinTarget } from "./sw-actions";

declare let self: ServiceWorkerGlobalScope;

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
void self.skipWaiting();
clientsClaim();

const ICON = "/icons/icon-192.png";

self.addEventListener("push", (event) => {
  let data: unknown = null;
  try {
    data = event.data?.json();
  } catch {
    // Not JSON: fall back to a generic notification below.
  }
  const parsed = pushPayload.safeParse(data);
  const payload = parsed.success
    ? parsed.data
    : { title: "ORDINEX", body: "", actions: [], url: "/", tag: undefined, checkin: undefined };

  // `actions` is supported on Android Chrome; other platforms ignore it.
  const options: NotificationOptions & { actions?: { action: string; title: string }[] } = {
    body: payload.body,
    tag: payload.tag,
    icon: ICON,
    badge: ICON,
    data: { url: payload.url, checkin: payload.checkin },
    actions: payload.actions,
  };
  event.waitUntil(self.registration.showNotification(payload.title, options));
});

async function openApp(url: string) {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const existing = windows[0];
  if (existing) {
    await existing.focus();
    await existing.navigate(url).catch(() => undefined);
    return;
  }
  await self.clients.openWindow(url);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data as { url?: string; checkin?: CheckinTarget } | null;
  const url = data?.url ?? "/";
  const checkin = data?.checkin;

  // A Full/Minimum tap without a check-in target (old notification) just opens the app.
  if ((event.action === "full" || event.action === "minimum") && checkin) {
    const action = event.action;
    event.waitUntil(
      recordCheckin(action, checkin).then((text) =>
        self.registration.showNotification(text.title, {
          body: text.body,
          tag: "ordinex-action-result",
          icon: ICON,
          data: { url },
        }),
      ),
    );
    return;
  }
  event.waitUntil(openApp(url));
});
