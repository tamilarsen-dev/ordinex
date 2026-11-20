import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, ErrorLine, Field, Icon, Loading, Prop, Props, Screen, Tag, TextInput, Th } from "../components/ui";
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
      <Screen title="Plan" icon="calendar">
        <div className="flex flex-col items-start gap-4">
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
    <Screen wide icon="calendar">
      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) save.mutate();
        }}
      >
        <input
          value={draft.name}
          onChange={(e) => edit({ ...draft, name: e.target.value })}
          placeholder="Untitled plan"
          maxLength={120}
          required
          aria-label="Plan name"
          className="w-full bg-transparent text-xl font-bold tracking-tight placeholder:text-faint focus:outline-none"
        />

        <Props>
          <Field label="Starts on" icon="calendar" hint="Week 1 begins on this day.">
            <TextInput type="date" value={draft.start_date} onChange={(e) => edit({ ...draft, start_date: e.target.value })} className="w-44" required />
          </Field>
          <Prop label="This week" icon="flag">
            {current !== null && current <= draft.weeks.length ? (
              <>
                <Tag tone="blue">Week {current}</Tag>
                <span className="truncate">{draft.weeks[current - 1]?.title}</span>
              </>
            ) : current !== null ? (
              <span className="text-muted">This plan has ended. Add weeks or change the start date to keep going.</span>
            ) : (
              <span className="text-faint">Not started</span>
            )}
          </Prop>
        </Props>

        <section className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5 border-b border-line pb-1">
            <span className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium">
              <Icon name="table" className="size-4" />
              Weeks
            </span>
          </div>
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[40rem] border-collapse text-sm">
              <thead>
                <tr>
                  <Th icon="flag" className="w-24">
                    Week
                  </Th>
                  <Th icon="text">Title</Th>
                  <Th icon="tag">Topics</Th>
                  <Th className="w-10">
                    <span className="sr-only">Remove</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {draft.weeks.map((w, i) => (
                  <tr key={i} className={`border-b border-line ${current === i + 1 ? "bg-tag-blue/40" : ""}`}>
                    <td className="px-2 whitespace-nowrap tnum">
                      Week {i + 1}
                    </td>
                    <td className="px-1">
                      <TextInput
                        aria-label={`Week ${i + 1} title`}
                        value={w.title}
                        onChange={(e) => editWeek(i, { title: e.target.value })}
                        placeholder="Arrays and hashing"
                        maxLength={120}
                        required
                      />
                    </td>
                    <td className="px-1">
                      <TextInput
                        aria-label={`Week ${i + 1} topics`}
                        value={w.topics}
                        onChange={(e) => editWeek(i, { topics: e.target.value })}
                        placeholder="Topics, separated by commas"
                      />
                    </td>
                    <td className="px-0">
                      {draft.weeks.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove week ${i + 1}`}
                          className="flex size-9 items-center justify-center rounded-md text-faint hover:bg-hover hover:text-tag-red-ink"
                          onClick={() => edit({ ...draft, weeks: draft.weeks.filter((_, j) => j !== i) })}
                        >
                          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                            <path d="M6 6l12 12M18 6 6 18" />
                          </svg>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {draft.weeks.length < MAX_WEEKS && (
            <button
              type="button"
              className="flex min-h-9 items-center gap-1.5 rounded-md px-2 text-sm text-muted hover:bg-hover"
              onClick={() => edit({ ...draft, weeks: [...draft.weeks, emptyWeek()] })}
            >
              <Icon name="plus" className="size-4" />
              New week
            </button>
          )}
        </section>

        <ErrorLine text={save.isError ? errorText(save.error) : null} />
        <div>
          <Button type="submit" disabled={!valid || save.isPending}>
            {save.isPending ? "Saving…" : saved ? "Saved" : isNew ? "Create plan" : "Save plan"}
          </Button>
        </div>
      </form>
    </Screen>
  );
}
