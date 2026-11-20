import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button, Chip, ErrorLine, Field, Icon, Loading, Screen, SelectInput, Section, Tag, TextInput, Th } from "../components/ui";
import { api, errorText } from "../lib/api";
import {
  guessDeviceLabel,
  pushState,
  resyncDevice,
  sendTestPush,
  subscribeDevice,
  unsubscribeDevice,
  type PushState,
} from "../lib/push";
import { keys, useDevices, useMe, useOff, useReminderLog, useToday } from "../lib/queries";
import { capFromText, changedSettings, SETTINGS_FIELDS, type SettingsDraft } from "../lib/settings";
import type { Theme } from "../lib/theme";
import { formatDay } from "../lib/today";
import type { Me, ReminderLog, Settings as SettingsRow } from "../lib/types";
import { formatShortDay } from "../lib/today";

const pick = (s: SettingsRow): SettingsDraft =>
  Object.fromEntries(SETTINGS_FIELDS.map((k) => [k, s[k]])) as SettingsDraft;

export default function Settings() {
  const me = useMe();
  const settings = me.data?.settings;
  if (!settings) return <Loading />;
  return (
    <Screen title="Settings" icon="settings">
      <ProfileForm saved={pick(settings)} />
      <ThemePicker theme={settings.theme} />
      <Devices />
      <RecentReminders timezone={settings.timezone} />
      <OffMode />
      <Section title="Your data">
        <p className="text-sm text-muted">Every check-in and evening review, as one spreadsheet file.</p>
        <a
          href="/api/export.csv"
          download
          className="inline-flex min-h-10 w-fit items-center gap-1.5 rounded-md border border-line px-3.5 text-sm hover:bg-hover"
        >
          <Icon name="download" className="size-4" />
          Export as CSV
        </a>
      </Section>
    </Screen>
  );
}

function TimeField({ label, hint, value, onChange }: { label: string; hint?: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label} hint={hint}>
      <TextInput type="time" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} className="w-36" required />
    </Field>
  );
}

function ProfileForm({ saved }: { saved: SettingsDraft }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState(saved);
  const [cap, setCap] = useState(saved.max_push_per_day === null ? "" : String(saved.max_push_per_day));
  const [bundle, setBundle] = useState(String(saved.bundle_window_min));
  const set = <K extends keyof SettingsDraft>(key: K, value: SettingsDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];

  const capValue = capFromText(cap);
  const bundleValue = Number(bundle);
  const capOk = capValue === null || (Number.isInteger(capValue) && capValue >= 0 && capValue <= 100);
  const bundleOk = bundle.trim() !== "" && Number.isInteger(bundleValue) && bundleValue >= 0 && bundleValue <= 120;
  const zoneOk = zones.length === 0 || zones.includes(draft.timezone);
  const valid = draft.name.trim() !== "" && capOk && bundleOk && zoneOk;

  const patch = valid ? changedSettings(saved, { ...draft, max_push_per_day: capValue, bundle_window_min: bundleValue }) : {};
  const dirty = Object.keys(patch).length > 0;

  const save = useMutation({
    mutationFn: () => api<SettingsRow>("/settings", { method: "PATCH", body: patch }),
    onSuccess: (row) => {
      qc.setQueryData<Me>(keys.me, { onboarded: true, settings: row });
      // Start the draft from what the server stored (trimmed text, normalised numbers).
      setDraft(pick(row));
      setCap(row.max_push_per_day === null ? "" : String(row.max_push_per_day));
      setBundle(String(row.bundle_window_min));
      // Name, time zone and times all change what Today shows.
      void qc.invalidateQueries({ queryKey: keys.today });
    },
  });

  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && dirty) save.mutate();
      }}
    >
      <Section title="Profile">
        <Field label="Name">
          <TextInput value={draft.name} onChange={(e) => set("name", e.target.value)} maxLength={60} required />
        </Field>
        <Field label="Who you're becoming" hint="Shown at the top of Today.">
          <TextInput value={draft.identity} onChange={(e) => set("identity", e.target.value)} maxLength={200} />
        </Field>
        <Field label="Time zone" hint="Change it when you travel. Your days and reminders follow it.">
          <TextInput value={draft.timezone} onChange={(e) => set("timezone", e.target.value)} list="settings-zones" />
          <datalist id="settings-zones">
            {zones.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
        </Field>
        {!zoneOk && <ErrorLine text="Pick a time zone from the list, like Asia/Jakarta." />}
      </Section>

      <Section title="Your day">
        <TimeField label="Evening check-in" hint="The check-in button appears on Today from this time." value={draft.checkin_time} onChange={(v) => set("checkin_time", v)} />
        <TimeField label="Morning reminder" value={draft.morning_time} onChange={(v) => set("morning_time", v)} />
        <TimeField
          label="Day ends at"
          hint="Until this time, a late night still counts as the day before."
          value={draft.day_end}
          onChange={(v) => set("day_end", v)}
        />
      </Section>

      <Section title="Reminders">
        <TimeField label="Quiet from" value={draft.quiet_start} onChange={(v) => set("quiet_start", v)} />
        <TimeField label="Quiet until" value={draft.quiet_end} onChange={(v) => set("quiet_end", v)} />
        <Field label="Most reminders per day" hint="Leave empty for no limit.">
          <TextInput type="number" inputMode="numeric" min={0} max={100} placeholder="No limit" className="w-36" value={cap} onChange={(e) => setCap(e.target.value)} />
        </Field>
        {!capOk && <ErrorLine text="Use a whole number from 0 to 100, or leave it empty." />}
        <Field label="Bundle reminders within (minutes)" hint="Reminders this close together arrive as one.">
          <TextInput type="number" inputMode="numeric" min={0} max={120} className="w-36" value={bundle} onChange={(e) => setBundle(e.target.value)} />
        </Field>
        {!bundleOk && <ErrorLine text="Use a whole number from 0 to 120." />}
      </Section>

      <ErrorLine text={save.isError ? errorText(save.error) : null} />
      <Button type="submit" disabled={!valid || !dirty || save.isPending}>
        {save.isPending ? "Saving…" : dirty || !save.isSuccess ? "Save changes" : "Saved"}
      </Button>
    </form>
  );
}

const THEMES: { value: Theme; label: string }[] = [
  { value: "system", label: "Match device" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function ThemePicker({ theme }: { theme: Theme }) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (next: Theme) => api<SettingsRow>("/settings", { method: "PATCH", body: { theme: next } }),
    // Switch at once; roll back if the save fails.
    onMutate: (next) => {
      const before = qc.getQueryData<Me>(keys.me);
      if (before?.settings) qc.setQueryData<Me>(keys.me, { ...before, settings: { ...before.settings, theme: next } });
      return { before };
    },
    onError: (_err, _next, ctx) => ctx?.before && qc.setQueryData(keys.me, ctx.before),
    onSuccess: (row) => qc.setQueryData<Me>(keys.me, { onboarded: true, settings: row }),
  });
  return (
    <Section title="Appearance">
      <div className="flex flex-wrap gap-2">
        {THEMES.map((t) => (
          <Chip key={t.value} selected={theme === t.value} onClick={() => theme !== t.value && save.mutate(t.value)}>
            {t.label}
          </Chip>
        ))}
      </div>
      <ErrorLine text={save.isError ? errorText(save.error) : null} />
    </Section>
  );
}

const PUSH_TEXT: Record<PushState, string> = {
  unsupported: "This browser can't receive notifications. On Android, use Chrome and install the app.",
  denied: "Notifications are blocked. Allow them in the browser's site settings, then come back.",
  off: "Notifications are off on this device.",
  on: "This device gets notifications.",
};

function formatWhen(iso: string | null): string {
  if (!iso) return "No notification delivered yet";
  return `Last delivered ${new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`;
}

function Devices() {
  const qc = useQueryClient();
  const devices = useDevices();
  const today = useToday();
  const [state, setState] = useState<PushState | null>(null);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [routineId, setRoutineId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    setState(await pushState());
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.ready : null;
    setEndpoint((await reg?.pushManager.getSubscription())?.endpoint ?? null);
    void qc.invalidateQueries({ queryKey: keys.devices });
  }

  useEffect(() => {
    // Heal a subscription the server lost, then show the real state.
    void resyncDevice(guessDeviceLabel())
      .catch(() => undefined)
      .then(refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on open
  }, []);

  async function run(task: () => Promise<string>) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await task());
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
      void refresh();
    }
  }

  const removeOther = useMutation({
    mutationFn: (ep: string) => api("/push/subscriptions", { method: "DELETE", body: { endpoint: ep } }),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.devices }),
  });

  return (
    <Section title="Notifications">
      <p className="text-sm">{state ? PUSH_TEXT[state] : "Checking this device…"}</p>
      <div className="flex flex-wrap gap-2">
        {state === "on" ? (
          <Button
            variant="quiet"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await unsubscribeDevice();
                return "Notifications turned off on this device.";
              })
            }
          >
            Turn off here
          </Button>
        ) : (
          <Button
            disabled={busy || state === null || state === "unsupported" || state === "denied"}
            onClick={() =>
              run(async () => {
                await subscribeDevice(guessDeviceLabel());
                return "Notifications are on.";
              })
            }
          >
            Turn on notifications
          </Button>
        )}
      </div>

      {(devices.data?.length ?? 0) > 0 && (
        <div className="flex flex-col gap-2">
          <Field label="Send a test notification" hint="Pick a routine to try the Full and Minimum buttons.">
            <SelectInput value={routineId} onChange={(e) => setRoutineId(e.target.value)}>
              <option value="">Plain test</option>
              {today.data?.routines.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Button
            variant="quiet"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const r = await sendTestPush(routineId || undefined);
                if (r.sent === 0) return "Nothing was delivered. Turn notifications on again on this device.";
                return `Sent to ${r.sent} device${r.sent === 1 ? "" : "s"}${r.failed ? `, ${r.failed} failed` : ""}.`;
              })
            }
          >
            Send test
          </Button>
        </div>
      )}
      {message && <p className="text-sm text-muted">{message}</p>}

      {devices.data && devices.data.length > 0 && (
        <ul className="divide-y divide-line border-y border-line text-sm">
          {devices.data.map((d) => {
            const mine = d.endpoint === endpoint;
            return (
              <li key={d.id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">
                    {d.device_label || "Unnamed device"}
                    {mine && <span className="ml-2 rounded-[4px] bg-tag-blue px-1.5 py-0.5 text-xs text-tag-blue-ink">This device</span>}
                  </span>
                  <span className="text-xs text-muted">{formatWhen(d.last_ok_at)}</span>
                </div>
                {!mine && (
                  <button
                    type="button"
                    className="min-h-11 px-2 text-sm text-muted"
                    disabled={removeOther.isPending}
                    onClick={() => {
                      if (window.confirm(`Stop notifications on "${d.device_label || "this device"}"?`)) removeOther.mutate(d.endpoint);
                    }}
                  >
                    Remove
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ErrorLine text={removeOther.isError ? errorText(removeOther.error) : devices.isError ? errorText(devices.error) : null} />
    </Section>
  );
}

function OffMode() {
  const qc = useQueryClient();
  const off = useOff();
  const [reason, setReason] = useState("");
  const after = () => {
    void qc.invalidateQueries({ queryKey: keys.off });
    void qc.invalidateQueries({ queryKey: keys.today });
  };
  const start = useMutation({
    mutationFn: () => api("/off", { method: "POST", body: { reason: reason.trim() || null } }),
    onSuccess: () => {
      setReason("");
      after();
    },
  });
  const stop = useMutation({ mutationFn: () => api("/off", { method: "DELETE" }), onSuccess: after });

  return (
    <Section title="Off mode">
      <p className="text-sm text-muted">
        For sick days, travel or rest. Reminders stop, and these days don't count in your consistency.
      </p>
      {off.isPending ? null : off.data ? (
        <>
          <p className="text-sm">
            You're off since {formatDay(off.data.start_date)}
            {off.data.reason ? ` (${off.data.reason})` : ""}.
          </p>
          <Button variant="quiet" disabled={stop.isPending} onClick={() => stop.mutate()}>
            I'm back
          </Button>
        </>
      ) : (
        <>
          <Field label="Reason" hint="Optional.">
            <TextInput value={reason} onChange={(e) => setReason(e.target.value)} placeholder="sick" maxLength={200} />
          </Field>
          <Button variant="quiet" disabled={start.isPending} onClick={() => start.mutate()}>
            Turn on Off mode
          </Button>
        </>
      )}
      <ErrorLine text={start.isError ? errorText(start.error) : stop.isError ? errorText(stop.error) : off.isError ? errorText(off.error) : null} />
    </Section>
  );
}

const KIND_LABEL: Record<ReminderLog["kind"], string> = {
  routine: "Routine",
  checkin: "Evening check-in",
  morning: "Morning target",
  nudge: "Nudge after a missed day",
};

const REMINDER_STATUS: Record<ReminderLog["status"], { label: string; tone: "green" | "gray" | "yellow" | "red" }> = {
  sent: { label: "Sent", tone: "green" },
  skipped_quiet: { label: "Quiet hours", tone: "gray" },
  skipped_cap: { label: "Daily limit", tone: "yellow" },
  failed: { label: "Failed", tone: "red" },
};

/** What the reminder scheduler did lately (D25). Rows with the same time went out as one push. */
function RecentReminders({ timezone }: { timezone: string }) {
  const log = useReminderLog();
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(undefined, { timeZone: timezone, hour: "2-digit", minute: "2-digit", hour12: false });
  return (
    <Section title="Recent reminders">
      <p className="text-sm text-muted">What the scheduler sent or skipped. Reminders with the same time arrived as one notification.</p>
      {log.isPending ? null : log.isError ? (
        <ErrorLine text={errorText(log.error)} />
      ) : log.data.length === 0 ? (
        <p className="text-sm text-faint">Nothing yet. Reminders start at the times set on your routines and above.</p>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[30rem] border-collapse text-sm">
            <thead>
              <tr>
                <Th icon="calendar">Day</Th>
                <Th icon="clock">Time</Th>
                <Th icon="bell">Reminder</Th>
                <Th icon="status">Result</Th>
              </tr>
            </thead>
            <tbody>
              {log.data.map((r, i) => (
                <tr key={`${r.sent_at}-${r.kind}-${i}`} className="[&>*]:border-b [&>*]:border-line">
                  <td className="h-9 px-2 whitespace-nowrap text-muted">{formatShortDay(r.date)}</td>
                  <td className="px-2 whitespace-nowrap tnum">{time(r.sent_at)}</td>
                  <td className="px-2">{r.routine ?? KIND_LABEL[r.kind]}</td>
                  <td className="px-2 whitespace-nowrap">
                    <Tag tone={REMINDER_STATUS[r.status].tone}>{REMINDER_STATUS[r.status].label}</Tag>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
