import { useCallback, useEffect, useState } from "react";
import {
  guessDeviceLabel,
  listTodayRoutines,
  pushState,
  resyncDevice,
  sendTestPush,
  subscribeDevice,
  unsubscribeDevice,
  type PushState,
  type TodayRoutine,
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
  const [routines, setRoutines] = useState<TodayRoutine[]>([]);
  const [routineId, setRoutineId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setState(await pushState());
    setRoutines(await listTodayRoutines().catch(() => []));
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await resyncDevice(guessDeviceLabel()).catch(() => undefined);
      const [nextState, nextRoutines] = await Promise.all([pushState(), listTodayRoutines().catch(() => [])]);
      if (cancelled) return;
      setState(nextState);
      setRoutines(nextRoutines);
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
        <p className="text-sm text-neutral-500">Push check: send a test notification and check in from its buttons.</p>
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
          <select
            className={secondary}
            value={routineId}
            onChange={(e) => setRoutineId(e.target.value)}
            aria-label="Test notification for"
          >
            <option value="">Plain test</option>
            {routines.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <button
            className={primary}
            disabled={busy || state !== "on"}
            onClick={() =>
              run(async () => {
                const r = await sendTestPush(routineId || undefined);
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
          <h2 className="text-sm font-medium">Today's check-ins</h2>
          <button className="text-sm text-neutral-500 underline" onClick={() => void refresh()}>
            Refresh
          </button>
        </div>
        {routines.length === 0 ? (
          <p className="text-sm text-neutral-500">No routines scheduled today.</p>
        ) : (
          <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
            {routines.map((r) => (
              <li key={r.id} className="flex justify-between py-2">
                <span>{r.name}</span>
                <span className="text-neutral-500 capitalize">{r.checkin ?? "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
