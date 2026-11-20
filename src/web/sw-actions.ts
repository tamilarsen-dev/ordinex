export type SpikeAction = "full" | "minimum";
export type NotificationText = { title: string; body: string };

const LABEL: Record<SpikeAction, string> = { full: "Full", minimum: "Minimum" };
const FAILED: NotificationText = {
  title: "Couldn't save — open ORDINEX",
  body: "Your login may have expired. Open the app and tap again.",
};

/**
 * Sends a notification action tap to the API from the service worker.
 * Only a 2xx JSON answer counts as saved: an expired Cloudflare Access session
 * shows up as a redirect or an HTML login page, never as a false "Saved".
 */
export async function recordAction(action: SpikeAction, fetchFn: typeof fetch = fetch): Promise<NotificationText> {
  try {
    const res = await fetchFn("/api/spike/actions", {
      method: "POST",
      credentials: "include",
      redirect: "manual",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const isJson = res.headers.get("content-type")?.includes("application/json") ?? false;
    if (!res.ok || !isJson) return FAILED;
    return { title: `Saved: ${LABEL[action]}`, body: "Recorded in ORDINEX." };
  } catch {
    return FAILED;
  }
}
