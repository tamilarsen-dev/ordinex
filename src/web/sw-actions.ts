export type CheckinAction = "full" | "minimum";
export type CheckinTarget = { routine_id: string; date: string };
export type NotificationText = { title: string; body: string };

const LABEL: Record<CheckinAction, string> = { full: "Full", minimum: "Minimum" };
const REJECTED: NotificationText = {
  title: "Couldn't save this check-in",
  body: "Open ORDINEX to check in from the app.",
};
const FAILED: NotificationText = {
  title: "Couldn't save — open ORDINEX",
  body: "Your login may have expired. Open the app and tap again.",
};

/**
 * Sends a Full/Minimum notification tap to `PUT /api/checkins` from the service worker.
 * Only a 2xx JSON answer counts as saved: an expired Cloudflare Access session
 * shows up as a redirect or an HTML login page, never as a false "Saved".
 */
export async function recordCheckin(
  action: CheckinAction,
  checkin: CheckinTarget,
  fetchFn: typeof fetch = fetch,
): Promise<NotificationText> {
  try {
    const res = await fetchFn("/api/checkins", {
      method: "PUT",
      credentials: "include",
      redirect: "manual",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ routine_id: checkin.routine_id, date: checkin.date, value: action, source: "notification" }),
    });
    const isJson = res.headers.get("content-type")?.includes("application/json") ?? false;
    if (!isJson) return FAILED;
    // A 4xx JSON answer comes from our API (logged in, but the check-in was refused).
    if (res.status >= 400 && res.status < 500) return REJECTED;
    if (!res.ok) return FAILED;
    return { title: `Saved: ${LABEL[action]}`, body: "Recorded in ORDINEX." };
  } catch {
    return FAILED;
  }
}
