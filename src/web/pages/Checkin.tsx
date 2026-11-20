import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button, Chip, ErrorLine, Loading, Screen, TextInput } from "../components/ui";
import { api, errorText } from "../lib/api";
import { checkinHeading, doneLine, targetQuestion } from "../lib/checkin";
import { keys, useToday } from "../lib/queries";
import { doneCount } from "../lib/today";
import type { Today as TodayData } from "../lib/types";

type Mode = "normal" | "minimum" | "off";
type Step = "sessions" | "mode" | "target" | "done";

export default function Checkin() {
  const today = useToday();
  if (today.isPending) return <Loading />;
  if (today.isError)
    return (
      <Screen>
        <ErrorLine text={errorText(today.error)} />
      </Screen>
    );
  return <Flow t={today.data} />;
}

function Flow({ t }: { t: TodayData }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  // D21: editing tonight's check-in starts from what was saved, so saving again doesn't wipe it.
  const saved = t.review;
  const [step, setStep] = useState<Step | null>(null);
  const [sessionsDone, setSessionsDone] = useState<string[]>(() =>
    (saved?.sessions_done ?? []).filter((id) => t.sessions.some((s) => s.id === id)),
  );
  const [mode, setMode] = useState<Mode>(saved?.mode ?? "normal");
  const [target, setTarget] = useState(saved?.tomorrow_target ?? "");

  const save = useMutation({
    mutationFn: (vars: { date: string; target: string | null }) =>
      api(`/reviews/${vars.date}`, {
        method: "PUT",
        body: {
          mode,
          sessions_done: mode === "off" ? [] : sessionsDone,
          tomorrow_target: vars.target,
          note: saved?.note ?? null,
        },
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: keys.today });
      setStep("done");
    },
  });

  const hasSessions = t.sessions.length > 0;
  const current: Step = step ?? (hasSessions ? "sessions" : "mode");
  const week = t.plan_week;
  const finish = (value: string | null) => save.mutate({ date: t.date, target: value?.trim() || null });
  const stepNo = { sessions: 1, mode: hasSessions ? 2 : 1, target: hasSessions ? 3 : 2, done: 0 }[current];
  const stepCount = hasSessions ? 3 : 2;

  if (current === "done") return <Done weekday={t.weekday} done={doneCount(t)} total={t.routines.length} target={target.trim()} week={week} />;

  return (
    <Screen
      action={
        <button type="button" className="text-sm text-muted" onClick={() => navigate("/")}>
          Close
        </button>
      }
      title={<span className="text-sm font-medium text-muted">Step {stepNo} of {stepCount}</span>}
    >
      <p className="text-lg leading-snug font-bold tracking-tight">{checkinHeading(t.name, t.weekday, week)}</p>
      <div className="flex gap-1" aria-hidden>
        {Array.from({ length: stepCount }, (_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i < stepNo ? "bg-ink" : "bg-line"}`} />
        ))}
      </div>

      {current === "sessions" && (
        <section className="flex flex-col gap-4">
          <h2 className="text-base font-semibold">What did you finish today?</h2>
          <div className="flex flex-wrap gap-2">
            {t.sessions.map((s) => (
              <Chip
                key={s.id}
                selected={sessionsDone.includes(s.id)}
                onClick={() =>
                  setSessionsDone((list) => (list.includes(s.id) ? list.filter((x) => x !== s.id) : [...list, s.id]))
                }
              >
                {s.name}
              </Chip>
            ))}
          </div>
          <Button onClick={() => setStep("mode")}>{sessionsDone.length ? "Next" : "Nothing finished, next"}</Button>
        </section>
      )}

      {current === "mode" && (
        <section className="flex flex-col gap-4">
          <h2 className="text-base font-semibold">Normal day or minimum day?</h2>
          <div className="flex flex-col gap-2">
            {(
              [
                ["normal", "Normal", "The full version counted today."],
                ["minimum", "Minimum", t.minimum_text || "The small version counted today."],
                ["off", "Off", "Today doesn't count. No pressure."],
              ] as const
            ).map(([value, label, hint]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
                className={`flex min-h-14 flex-col justify-center rounded-md border px-3.5 text-left transition-colors ${
                  mode === value ? "border-act bg-tag-blue/50" : "border-line hover:bg-hover"
                }`}
              >
                <span className="text-sm font-semibold">{label}</span>
                <span className="text-sm text-muted">{hint}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            {hasSessions && (
              <Button variant="quiet" onClick={() => setStep("sessions")}>
                Back
              </Button>
            )}
            <Button className="flex-1" onClick={() => setStep("target")}>
              Next
            </Button>
          </div>
        </section>
      )}

      {current === "target" && (
        <section className="flex flex-col gap-4">
          <h2 className="text-base font-semibold">{targetQuestion(week)}</h2>
          {week && week.topics.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {week.topics.map((topic) => (
                <Chip
                  key={topic}
                  selected={target.includes(topic)}
                  onClick={() => setTarget((v) => (v.includes(topic) ? v : v ? `${v}, ${topic}` : topic))}
                >
                  {topic}
                </Chip>
              ))}
            </div>
          )}
          <TextInput
            boxed
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="e.g. finish closures & scope"
            maxLength={200}
            aria-label="Tomorrow's target"
          />
          <ErrorLine text={save.isError ? errorText(save.error) : null} />
          <div className="flex gap-2">
            <Button variant="quiet" onClick={() => setStep("mode")}>
              Back
            </Button>
            <Button className="flex-1" disabled={save.isPending} onClick={() => finish(target)}>
              {save.isPending ? "Saving…" : "Save check-in"}
            </Button>
          </div>
          <button type="button" className="self-center text-sm text-muted" disabled={save.isPending} onClick={() => finish(null)}>
            Skip the target and save
          </button>
        </section>
      )}
    </Screen>
  );
}

/** The one reward moment (SPEC §5.2): a ring closes, then the summary appears. */
function Done({
  weekday,
  done,
  total,
  target,
  week,
}: {
  weekday: number;
  done: number;
  total: number;
  target: string;
  week: Parameters<typeof doneLine>[1];
}) {
  const reduce = useReducedMotion();
  const draw = reduce ? { duration: 0 } : { duration: 0.9, ease: [0.2, 0.8, 0.2, 1] as const };
  return (
    <Screen>
      <div className="flex flex-col items-center gap-6 pt-16 text-center">
        <svg viewBox="0 0 120 120" className="size-36" aria-hidden>
          <circle cx="60" cy="60" r="50" fill="none" stroke="var(--line)" strokeWidth="10" />
          <motion.circle
            cx="60"
            cy="60"
            r="50"
            fill="none"
            stroke="var(--tag-green-ink)"
            strokeWidth="10"
            strokeLinecap="round"
            transform="rotate(-90 60 60)"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={draw}
          />
          <motion.path
            d="m40 61 14 14 27-29"
            fill="none"
            stroke="var(--act)"
            strokeWidth="9"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={reduce ? { duration: 0 } : { delay: 0.7, duration: 0.4 }}
          />
        </svg>
        <motion.div
          className="flex flex-col gap-2"
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reduce ? 0 : 0.9, duration: 0.3 }}
        >
          <h1 className="text-lg font-bold">{doneLine(weekday, week)}</h1>
          {total > 0 && (
            <p className="text-base text-muted">
              {done} of {total} routines done today.
            </p>
          )}
          {target && <p className="text-base">Tomorrow: {target}</p>}
        </motion.div>
        <Link to="/" className="mt-4 flex min-h-10 items-center rounded-md bg-act px-4 text-sm font-medium text-act-ink">
          Back to Today
        </Link>
      </div>
    </Screen>
  );
}
