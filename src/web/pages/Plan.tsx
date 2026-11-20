import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, ErrorLine, Field, Loading, Screen, TextInput } from "../components/ui";
import { api, errorText } from "../lib/api";
import { emptyWeek, planToDraft, planToInput, type PlanDraft, type WeekDraft } from "../lib/plan";
import { keys, usePlan, useToday } from "../lib/queries";
import type { Plan as PlanRow } from "../lib/types";

const MAX_WEEKS = 104;

export default function Plan() {
  const plan = usePlan();
  const today = useToday();
  const [creating, setCreating] = useState(false);
  if (plan.isPending || today.isPending) return <Loading />;
  if (plan.isError) {
    return (
      <Screen title="Plan">
        <ErrorLine text={errorText(plan.error)} />
      </Screen>
    );
  }

  if (!plan.data && !creating) {
    return (
      <Screen title="Plan">
        <div className="flex flex-col gap-4">
          <p className="text-base">No plan yet.</p>
          <p className="text-sm text-muted">
            A plan gives each week a title and topics. Today shows the current week, and the evening check-in offers its topics
            as tomorrow's target.
          </p>
          <Button onClick={() => setCreating(true)}>Create a plan</Button>
        </div>
      </Screen>
    );
  }

  const initial: PlanDraft = plan.data
    ? planToDraft(plan.data)
    : { name: "", start_date: today.data?.date ?? "", weeks: [emptyWeek()] };
  return <PlanForm key={plan.data?.id ?? "new"} initial={initial} current={plan.data?.current_week ?? null} isNew={!plan.data} />;
}

function PlanForm({ initial, current, isNew }: { initial: PlanDraft; current: number | null; isNew: boolean }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(false);
  const edit = (next: PlanDraft) => {
    setSaved(false);
    setDraft(next);
  };
  const editWeek = (i: number, patch: Partial<WeekDraft>) =>
    edit({ ...draft, weeks: draft.weeks.map((w, j) => (j === i ? { ...w, ...patch } : w)) });

  const save = useMutation({
    mutationFn: () => api<{ plan: PlanRow | null }>("/plan", { method: "PUT", body: planToInput(draft) }),
    onSuccess: ({ plan }) => {
      qc.setQueryData(keys.plan, plan);
      void qc.invalidateQueries({ queryKey: keys.today });
      setSaved(true);
    },
  });

  const valid = draft.name.trim() !== "" && draft.start_date !== "" && draft.weeks.every((w) => w.title.trim() !== "");

  return (
    <Screen title="Plan">
      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) save.mutate();
        }}
      >
        <Field label="Name">
          <TextInput value={draft.name} onChange={(e) => edit({ ...draft, name: e.target.value })} placeholder="DSA in 12 weeks" maxLength={120} required />
        </Field>
        <Field label="Starts on" hint="Week 1 begins on this day.">
          <TextInput type="date" value={draft.start_date} onChange={(e) => edit({ ...draft, start_date: e.target.value })} required />
        </Field>
        {current !== null && current > draft.weeks.length && (
          <p className="text-sm text-muted">This plan has ended. Add weeks or change the start date to keep going.</p>
        )}

        <ol className="flex flex-col divide-y divide-line border-y border-line">
          {draft.weeks.map((w, i) => (
            <li key={i} className="flex flex-col gap-3 py-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">
                  Week {i + 1}
                  {current === i + 1 && <span className="ml-2 text-xs font-semibold text-act">This week</span>}
                </span>
                {draft.weeks.length > 1 && (
                  <button
                    type="button"
                    className="min-h-11 px-2 text-sm text-muted"
                    onClick={() => edit({ ...draft, weeks: draft.weeks.filter((_, j) => j !== i) })}
                  >
                    Remove
                  </button>
                )}
              </div>
              <TextInput
                aria-label={`Week ${i + 1} title`}
                value={w.title}
                onChange={(e) => editWeek(i, { title: e.target.value })}
                placeholder="Arrays and hashing"
                maxLength={120}
                required
              />
              <TextInput
                aria-label={`Week ${i + 1} topics`}
                value={w.topics}
                onChange={(e) => editWeek(i, { topics: e.target.value })}
                placeholder="Topics, separated by commas"
              />
            </li>
          ))}
        </ol>
        {draft.weeks.length < MAX_WEEKS && (
          <Button variant="quiet" onClick={() => edit({ ...draft, weeks: [...draft.weeks, emptyWeek()] })}>
            Add week
          </Button>
        )}

        <ErrorLine text={save.isError ? errorText(save.error) : null} />
        <Button type="submit" disabled={!valid || save.isPending}>
          {save.isPending ? "Saving…" : saved ? "Saved" : isNew ? "Create plan" : "Save plan"}
        </Button>
      </form>
    </Screen>
  );
}
