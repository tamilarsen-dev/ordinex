import { base64urlDecode } from "../../shared/base64url";

export type PushState = "unsupported" | "denied" | "off" | "on";

export async function pushState(): Promise<PushState> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription()) ? "on" : "off";
}

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    // Prefer the server's explanation, e.g. a misconfigured secret.
    const detail = await res
      .json()
      .then((body: { error?: unknown }) => (typeof body.error === "string" ? body.error : null))
      .catch(() => null);
    throw new Error(detail ?? `${init?.method ?? "GET"} ${path} failed: ${res.status}`);
  }
  return res;
}

async function register(sub: PushSubscription, label: string) {
  const json = sub.toJSON();
  await api("/push/subscriptions", {
    method: "POST",
    body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys, device_label: label }),
  });
}

/** Asks for permission, subscribes this browser, and registers it with the Worker. */
export async function subscribeDevice(label: string): Promise<void> {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications were not allowed.");
  const { key } = (await (await api("/push/vapid-public-key")).json()) as { key: string };
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64urlDecode(key) }));
  await register(sub, label);
}

/**
 * Re-sends this browser's existing subscription to the Worker (an idempotent upsert).
 * Heals the case where the browser is subscribed but the server lost or never got the row,
 * e.g. the first registration request failed, or the device was removed after a 404/410.
 */
export async function resyncDevice(label: string): Promise<void> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (sub) await register(sub, label);
}

export async function unsubscribeDevice(): Promise<void> {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  await api("/push/subscriptions", { method: "DELETE", body: JSON.stringify({ endpoint: sub.endpoint }) });
  await sub.unsubscribe();
}

export type TestPushResult = { sent: number; removed: number; failed: number };

/** Without a routine: a plain test push. With one: a routine push with Full/Minimum for today. */
export async function sendTestPush(routineId?: string): Promise<TestPushResult> {
  const init: RequestInit = { method: "POST" };
  if (routineId) init.body = JSON.stringify({ routine_id: routineId });
  return (await api("/push/test", init)).json() as Promise<TestPushResult>;
}

export type TodayRoutine = { id: string; name: string; checkin: string | null };

/** Today's scheduled routines with their check-in, or [] before onboarding. */
export async function listTodayRoutines(): Promise<TodayRoutine[]> {
  const res = await api("/today");
  return ((await res.json()) as { routines: TodayRoutine[] }).routines;
}

/** A readable default label, e.g. "Android Chrome". */
export function guessDeviceLabel(): string {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad/.test(ua)
      ? "iOS"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac/.test(ua)
          ? "macOS"
          : "Device";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  return `${os} ${browser}`;
}
