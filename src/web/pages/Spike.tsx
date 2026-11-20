import { useCallback, useEffect, useState } from "react";
import {
  guessDeviceLabel,
  listSpikeActions,
  pushState,
  resyncDevice,
  sendTestPush,
  subscribeDevice,
  unsubscribeDevice,
  type PushState,
  type SpikeActionRow,
} from "../lib/push";

const STATE_TEXT: Record<PushState, string> = {
  unsupported: "This browser can't receive push. On Android, use Chrome and install the app.",
  denied: "Notifications are blocked. Allow them in the browser's site settings.",
  off: "Notifications are off on this device.",
  on: "This device receives notifications.",
};

const primary =
  "rounded-lg bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900";
const secondary = "rounded-lg border border-neutral-300 px-4 py-2 text-sm disabled:opacity-50 dark:border-neutral-700";

export default function Spike() {
  const [state, setState] = useState<PushState | null>(null);
  const [actions, setActions] = useState<SpikeActionRow[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setState(await pushState());
    setActions(await listSpikeActions().catch(() => []));
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await resyncDevice(guessDeviceLabel()).catch(() => undefined);
      const [nextState, nextActions] = await Promise.all([pushState(), listSpikeActions().catch(() => [])]);
      if (cancelled) return;
      setState(nextState);
      setActions(nextActions);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function run(task: () => Promise<string>) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await task());
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      void refresh();
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">ORDINEX</h1>
        <p className="text-sm text-neutral-500">Push spike: prove a notification button can write to the database.</p>
      </header>

      <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
        <p className="text-sm">{state ? STATE_TEXT[state] : "Checking…"}</p>
        <div className="flex flex-wrap gap-2">
          {state === "on" ? (
            <button
              className={secondary}
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await unsubscribeDevice();
                  return "Notifications turned off.";
                })
              }
            >
              Turn off
            </button>
          ) : (
            <button
              className={primary}
              disabled={busy || state === "unsupported" || state === "denied"}
              onClick={() =>
                run(async () => {
                  await subscribeDevice(guessDeviceLabel());
                  return "Notifications enabled.";
                })
              }
            >
              Enable notifications
            </button>
          )}
          <button
            className={primary}
            disabled={busy || state !== "on"}
            onClick={() =>
              run(async () => {
                const r = await sendTestPush();
                return `Sent ${r.sent} · removed ${r.removed} · failed ${r.failed}`;
              })
            }
          >
            Send test
          </button>
        </div>
        {message && <p className="text-sm text-neutral-600 dark:text-neutral-400">{message}</p>}
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">Recorded taps</h2>
          <button className="text-sm text-neutral-500 underline" onClick={() => void refresh()}>
            Refresh
          </button>
        </div>
        {actions.length === 0 ? (
          <p className="text-sm text-neutral-500">None yet. Send a test and tap Full on the notification.</p>
        ) : (
          <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
            {actions.map((a) => (
              <li key={a.id} className="flex justify-between py-2">
                <span className="capitalize">{a.action}</span>
                <time className="text-neutral-500" dateTime={a.created_at}>
                  {new Date(a.created_at).toLocaleString()}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
