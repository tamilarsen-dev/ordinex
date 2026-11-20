import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { RoutinePill } from "../components/RoutinePill";
import { Sheet } from "../components/Sheet";
import { Button, ErrorLine, Loading, Screen } from "../components/ui";
import { api, errorText } from "../lib/api";
import { keys, useToday } from "../lib/queries";
import { doneCount, greeting, weekdayName, withCheckin } from "../lib/today";
import type { CheckinValue, Today as TodayData, TodayRoutine } from "../lib/types";

type CheckinVars = { routine: TodayRoutine; value: CheckinValue; date: string };

const CHOICES: { value: CheckinValue; label: string; hint: (r: TodayRoutine) => string }[] = [
  { value: "full", label: "Done", hint: (r) => r.full_version },
  { value: "minimum", label: "Minimum", hint: (r) => r.minimum_version },
  { value: "missed", label: "Missed", hint: () => "Didn't happen today" },
  { value: "off", label: "Off", hint: () => "Doesn't count today" },
];

export default function Today() {
  const today = useToday();
  const qc = useQueryClient();
  const [sheetFor, setSheetFor] = useState<TodayRoutine | null>(null);
  const [error, setError] = useState<string | null>(null);

  const checkin = useMutation({
    mutationFn: ({ routine, value, date }: CheckinVars) =>
      api("/checkins", { method: "PUT", body: { routine_id: routine.id, value, date, source: "app" } }),
    onMutate: async ({ routine, value }) => {
      setError(null);
      await qc.cancelQueries({ queryKey: keys.today });
      const previous = qc.getQueryData<TodayData>(keys.today);
      if (previous) qc.setQueryData(keys.today, withCheckin(previous, routine.id, value));
      return { previous };
    },
    onError: (err, { routine }, ctx) => {
      if (ctx?.previous) qc.setQueryData(keys.today, ctx.previous);
      setError(`${routine.name}: ${errorText(err)}`);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.today }),
  });

  if (today.isPending) return <Loading />;
  if (today.isError)
    return (
      <Screen>
        <ErrorLine text={errorText(today.error)} />
        <Button variant="quiet" onClick={() => void today.refetch()}>
          Try again
        </Button>
      </Screen>
    );

  const t = today.data;
  const save = (routine: TodayRoutine, value: CheckinValue) => checkin.mutate({ routine, value, date: t.date });
  const missed = new Set(t.missed_yesterday);
  const done = doneCount(t);
  const week = t.plan_week;

  return (
    <Screen>
      <header className="flex flex-col gap-2">
        <p className="text-sm text-muted">
          {weekdayName(t.weekday)}
          {week ? `, week ${week.week_no}: ${week.title}` : ""}
        </p>
        <h1 className="text-xl font-bold tracking-tight">
          {greeting(t.time)}, {t.name}.
        </h1>
        {t.identity && <p className="text-lg leading-snug font-medium text-ink/80">{t.identity}</p>}
      </header>

      {t.is_off && (
        <p className="rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-muted">
          Off today. Reminders are paused and today doesn't count in your stats.
        </p>
      )}

      {!t.is_off && missed.size > 0 && (
        <p className="rounded-2xl bg-sun/15 px-4 py-3 text-sm">
          Yesterday slipped. Today, just the minimum is enough.
        </p>
      )}

      {t.tomorrow_target && (
        <section className="border-l-4 border-act pl-4">
          <h2 className="text-sm text-muted">Today's target</h2>
          <p className="text-base font-semibold">{t.tomorrow_target}</p>
        </section>
      )}

      <section className="flex flex-col gap-3" aria-label="Routines">
        {t.routines.length > 0 && (
          <p className="text-sm text-muted">
            {done === t.routines.length && done > 0 ? "All done for today." : `${done} of ${t.routines.length} done`}
          </p>
        )}
        {t.routines.map((r) => (
          <RoutinePill
            key={r.id}
            routine={r}
            highlightMinimum={missed.has(r.id)}
            onTap={() => (r.checkin === "full" ? setSheetFor(r) : save(r, "full"))}
            onMore={() => setSheetFor(r)}
          />
        ))}
        {t.routines.length === 0 && (
          <div className="flex flex-col items-start gap-3 py-6">
            <p className="text-base">Nothing scheduled today.</p>
            <Link to="/routines/new" className="text-sm font-semibold text-act">
              Add a routine
            </Link>
          </div>
        )}
        <ErrorLine text={error} />
      </section>

      {t.checkin_open && !t.review_done && (
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 px-5 pb-3">
          <Link
            to="/checkin"
            className="mx-auto flex min-h-14 max-w-md items-center justify-center rounded-2xl bg-act text-base font-semibold text-act-ink shadow-[0_8px_24px_-12px_var(--act)]"
          >
            Start evening check-in
          </Link>
        </div>
      )}
      {t.review_done && (
        <p className="text-sm text-muted">
          Check-in for {weekdayName(t.weekday)} saved.{" "}
          <Link to="/checkin" className="font-semibold text-act">
            Edit
          </Link>
        </p>
      )}

      <Sheet open={sheetFor !== null} onClose={() => setSheetFor(null)} title={sheetFor?.name ?? ""}>
        {sheetFor && (
          <ul className="flex flex-col gap-2">
            {CHOICES.map((c) => (
              <li key={c.value}>
                <button
                  type="button"
                  className={`flex min-h-14 w-full flex-col justify-center rounded-2xl border px-4 text-left ${
                    sheetFor.checkin === c.value ? "border-act" : "border-line"
                  }`}
                  onClick={() => {
                    save(sheetFor, c.value);
                    setSheetFor(null);
                  }}
                >
                  <span className="text-base font-semibold">{c.label}</span>
                  <span className="text-sm text-muted">{c.hint(sheetFor)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </Screen>
  );
}
