import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { Button, Chip, ErrorLine, Field, Screen, TextInput } from "../components/ui";
import { api, errorText } from "../lib/api";
import { ROUTINE_COLORS } from "../lib/color";
import { guessDeviceLabel, subscribeDevice } from "../lib/push";
import { useMe } from "../lib/queries";
import type { Session } from "../lib/types";

type Step = "name" | "timezone" | "identity" | "routines" | "notifications" | "install";
const STEPS: Step[] = ["name", "timezone", "identity", "routines", "notifications", "install"];

type DraftRoutine = { name: string; full_version: string; minimum_version: string };

/** Starting points only; everything is editable. No personal data. */
const TEMPLATES: DraftRoutine[] = [
  { name: "Read", full_version: "20 pages", minimum_version: "1 page" },
  { name: "Move", full_version: "30 min workout", minimum_version: "5 push-ups" },
  { name: "Code", full_version: "Ship one small feature", minimum_version: "1 commit" },
  { name: "Language", full_version: "30 min practice", minimum_version: "5 min" },
  { name: "Journal", full_version: "1 page", minimum_version: "1 sentence" },
  { name: "Problem solving", full_version: "1 medium problem", minimum_version: "1 easy problem" },
];

const MAX_ROUTINES = 5;

export default function Welcome() {
  const me = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  // Someone who already finished onboarding and opens /welcome goes straight to Today.
  const [alreadyOnboarded] = useState(() => me.data?.onboarded === true);
  const [step, setStep] = useState<Step>("name");
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [identity, setIdentity] = useState("");
  const [routines, setRoutines] = useState<DraftRoutine[]>([]);
  const created = useRef(new Set<number>());
  const [notifyError, setNotifyError] = useState<string | null>(null);

  const saveAll = useMutation({
    mutationFn: async () => {
      await api("/settings", { method: "PATCH", body: { name: name.trim(), timezone, identity: identity.trim() } });
      // D16: one session to start with. Reuse an existing one on retry, never create a second.
      const sessions = await api<Session[]>("/sessions");
      const session = sessions[0] ?? (await api<Session>("/sessions", { method: "POST", body: { name: "Main" } }));
      for (const [i, r] of routines.entries()) {
        if (created.current.has(i)) continue;
        await api("/routines", {
          method: "POST",
          body: { ...r, name: r.name.trim(), color: ROUTINE_COLORS[i % ROUTINE_COLORS.length], session_id: session.id },
        });
        created.current.add(i);
      }
    },
    onSuccess: async () => {
      await qc.invalidateQueries();
      setStep("notifications");
    },
  });

  if (alreadyOnboarded) return <Navigate to="/" replace />;

  const index = STEPS.indexOf(step);
  const next = () => setStep(STEPS[index + 1] ?? "install");
  const back = () => setStep(STEPS[index - 1] ?? "name");
  const finish = () => navigate("/", { replace: true });
  const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];

  const editRoutine = (i: number, patch: Partial<DraftRoutine>) =>
    setRoutines((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const routinesValid =
    routines.length > 0 && routines.every((r) => r.name.trim() && r.full_version.trim() && r.minimum_version.trim());

  return (
    <Screen title={<span className="text-sm font-medium text-muted">Step {index + 1} of {STEPS.length}</span>}>
      {step === "name" && (
        <form
          className="flex flex-col gap-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) next();
          }}
        >
          <h1 className="text-xl leading-tight font-bold tracking-tight">Let's set up your days.</h1>
          <Field label="What should we call you?">
            <TextInput boxed value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={60} autoComplete="given-name" />
          </Field>
          <Button type="submit" disabled={!name.trim()}>
            Continue
          </Button>
        </form>
      )}

      {step === "timezone" && (
        <form
          className="flex flex-col gap-6"
          onSubmit={(e) => {
            e.preventDefault();
            next();
          }}
        >
          <h1 className="text-xl leading-tight font-bold tracking-tight">Where are you?</h1>
          <Field label="Time zone" hint="Your days and reminders follow this. Change it in Settings when you travel.">
            <TextInput boxed value={timezone} onChange={(e) => setTimezone(e.target.value)} list="zones" />
            <datalist id="zones">
              {zones.map((z) => (
                <option key={z} value={z} />
              ))}
            </datalist>
          </Field>
          <div className="flex gap-2">
            <Button variant="quiet" onClick={back}>
              Back
            </Button>
            <Button type="submit" className="flex-1" disabled={zones.length > 0 && !zones.includes(timezone)}>
              Continue
            </Button>
          </div>
        </form>
      )}

      {step === "identity" && (
        <form
          className="flex flex-col gap-6"
          onSubmit={(e) => {
            e.preventDefault();
            next();
          }}
        >
          <h1 className="text-xl leading-tight font-bold tracking-tight">Who are you becoming?</h1>
          <Field label="One sentence about the person you're building" hint="It sits at the top of Today. You can skip it.">
            <TextInput boxed value={identity} onChange={(e) => setIdentity(e.target.value)} placeholder="I am someone who writes code every day" maxLength={200} />
          </Field>
          <div className="flex gap-2">
            <Button variant="quiet" onClick={back}>
              Back
            </Button>
            <Button type="submit" className="flex-1">
              {identity.trim() ? "Continue" : "Skip for now"}
            </Button>
          </div>
        </form>
      )}

      {step === "routines" && (
        <section className="flex flex-col gap-5">
          <h1 className="text-xl leading-tight font-bold tracking-tight">Pick 1 to 5 routines.</h1>
          <p className="text-sm text-muted">Start small. Every routine has a minimum version for the busy days.</p>
          <div className="flex flex-wrap gap-2">
            {TEMPLATES.map((t) => {
              const picked = routines.some((r) => r.name === t.name);
              return (
                <Chip
                  key={t.name}
                  selected={picked}
                  onClick={() =>
                    setRoutines((list) =>
                      picked ? list.filter((r) => r.name !== t.name) : list.length < MAX_ROUTINES ? [...list, { ...t }] : list,
                    )
                  }
                >
                  {t.name}
                </Chip>
              );
            })}
            <Chip
              selected={false}
              onClick={() =>
                setRoutines((list) => (list.length < MAX_ROUTINES ? [...list, { name: "", full_version: "", minimum_version: "" }] : list))
              }
            >
              Your own
            </Chip>
          </div>
          <ul className="flex flex-col gap-4">
            {routines.map((r, i) => (
              <li key={i} className="flex flex-col gap-2 border-l-4 pl-3" style={{ borderColor: ROUTINE_COLORS[i % ROUTINE_COLORS.length] }}>
                <Field label="Name">
                  <TextInput boxed value={r.name} onChange={(e) => editRoutine(i, { name: e.target.value })} placeholder="Read" maxLength={60} />
                </Field>
                <Field label="Full version">
                  <TextInput boxed value={r.full_version} onChange={(e) => editRoutine(i, { full_version: e.target.value })} placeholder="20 pages" maxLength={200} />
                </Field>
                <Field label="Minimum version">
                  <TextInput boxed value={r.minimum_version} onChange={(e) => editRoutine(i, { minimum_version: e.target.value })} placeholder="1 page" maxLength={200} />
                </Field>
              </li>
            ))}
          </ul>
          <ErrorLine text={saveAll.isError ? errorText(saveAll.error) : null} />
          <div className="flex gap-2">
            <Button variant="quiet" onClick={back} disabled={saveAll.isPending}>
              Back
            </Button>
            <Button className="flex-1" disabled={!routinesValid || saveAll.isPending} onClick={() => saveAll.mutate()}>
              {saveAll.isPending ? "Saving…" : "Save and continue"}
            </Button>
          </div>
        </section>
      )}

      {step === "notifications" && (
        <section className="flex flex-col gap-5">
          <h1 className="text-xl leading-tight font-bold tracking-tight">Get a nudge at the right time.</h1>
          <p className="text-base text-muted">
            Reminders for your routines and the evening check-in. You decide the times and quiet hours in Settings.
          </p>
          <ErrorLine text={notifyError} />
          <Button
            onClick={async () => {
              setNotifyError(null);
              try {
                await subscribeDevice(guessDeviceLabel());
                next();
              } catch (err) {
                setNotifyError(err instanceof Error ? err.message : "Couldn't turn on notifications.");
              }
            }}
          >
            Turn on notifications
          </Button>
          <button type="button" className="self-center text-sm text-muted" onClick={next}>
            Not now
          </button>
        </section>
      )}

      {step === "install" && (
        <section className="flex flex-col gap-5">
          <h1 className="text-xl leading-tight font-bold tracking-tight">Keep it one tap away.</h1>
          <p className="text-base text-muted">
            On Android, open the browser menu and choose “Install app” or “Add to Home screen”. ORDINEX then opens like a normal app.
          </p>
          <Button onClick={finish}>Go to Today</Button>
        </section>
      )}
    </Screen>
  );
}
