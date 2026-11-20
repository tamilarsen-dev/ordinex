import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Button, ErrorLine, Field, Loading, Screen, TextInput } from "../components/ui";
import { api, errorText } from "../lib/api";
import { ROUTINE_COLORS } from "../lib/color";
import { keys, useRoutines, useSessions } from "../lib/queries";
import { DAY_SHORT } from "../lib/routine";
import type { Routine } from "../lib/types";

type Draft = Pick<
  Routine,
  "name" | "identity" | "full_version" | "minimum_version" | "after_what" | "time" | "place" | "days" | "color" | "session_id"
>;

const EMPTY: Draft = {
  name: "",
  identity: "",
  full_version: "",
  minimum_version: "",
  after_what: "",
  time: null,
  place: "",
  days: "1111111",
  color: ROUTINE_COLORS[0]!,
  session_id: null,
};

export default function RoutineForm() {
  const { id } = useParams();
  const routines = useRoutines();
  const sessions = useSessions();
  if (routines.isPending || sessions.isPending) return <Loading />;
  const existing = id ? routines.data?.find((r) => r.id === id) : undefined;
  if (id && !existing) {
    return (
      <Screen title="Routine">
        <p className="text-base text-muted">This routine doesn't exist or was archived.</p>
      </Screen>
    );
  }
  return <Form key={id ?? "new"} existing={existing} sessions={sessions.data ?? []} />;
}

function Form({ existing, sessions }: { existing?: Routine; sessions: { id: string; name: string }[] }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft>(() => (existing ? { ...existing } : { ...EMPTY, session_id: sessions[0]?.id ?? null }));
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const done = () => {
    void qc.invalidateQueries({ queryKey: keys.routines });
    void qc.invalidateQueries({ queryKey: keys.today });
    navigate("/routines");
  };
  const save = useMutation({
    mutationFn: () =>
      existing
        ? api(`/routines/${existing.id}`, { method: "PATCH", body: draft })
        : api("/routines", { method: "POST", body: draft }),
    onSuccess: done,
  });
  const archive = useMutation({
    mutationFn: () => api(`/routines/${existing!.id}`, { method: "DELETE" }),
    onSuccess: done,
  });

  const valid = draft.name.trim() && draft.full_version.trim() && draft.minimum_version.trim() && draft.days.includes("1");

  return (
    <Screen
      title={existing ? "Edit routine" : "New routine"}
      action={
        <button type="button" className="text-sm text-muted" onClick={() => navigate("/routines")}>
          Cancel
        </button>
      }
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) save.mutate();
        }}
      >
        <Field label="Name">
          <TextInput value={draft.name} onChange={(e) => set("name", e.target.value)} placeholder="DSA" maxLength={60} required />
        </Field>
        <Field label="Full version" hint="What a good day looks like.">
          <TextInput value={draft.full_version} onChange={(e) => set("full_version", e.target.value)} placeholder="1 medium problem" maxLength={200} required />
        </Field>
        <Field label="Minimum version" hint="So small you can do it on a bad day. Under 2 minutes is ideal.">
          <TextInput value={draft.minimum_version} onChange={(e) => set("minimum_version", e.target.value)} placeholder="1 easy problem" maxLength={200} required />
        </Field>
        <Field label="Who this makes you" hint="Optional. Read it as “I am someone who…”.">
          <TextInput value={draft.identity} onChange={(e) => set("identity", e.target.value)} placeholder="I solve problems daily" maxLength={200} />
        </Field>
        <Field label="After what" hint="Optional. The cue that comes right before it.">
          <TextInput value={draft.after_what} onChange={(e) => set("after_what", e.target.value)} placeholder="after closing the shop" maxLength={200} />
        </Field>
        <Field label="Where">
          <TextInput value={draft.place} onChange={(e) => set("place", e.target.value)} placeholder="desk" maxLength={200} />
        </Field>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium">Days</legend>
          <div className="grid grid-cols-7 gap-1.5">
            {DAY_SHORT.map((d, i) => {
              const on = draft.days[i] === "1";
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set("days", draft.days.slice(0, i) + (on ? "0" : "1") + draft.days.slice(i + 1))}
                  className={`min-h-11 rounded-xl border text-xs font-semibold ${on ? "border-act bg-act text-act-ink" : "border-line text-muted"}`}
                >
                  {d}
                </button>
              );
            })}
          </div>
          {!draft.days.includes("1") && <span className="text-xs text-red-700 dark:text-red-300">Pick at least one day.</span>}
        </fieldset>

        <Field label="Reminder time" hint="Leave empty for no reminder of its own.">
          <div className="flex gap-2">
            <TextInput type="time" value={draft.time ?? ""} onChange={(e) => set("time", e.target.value || null)} className="flex-1" />
            {draft.time && (
              <Button variant="quiet" onClick={() => set("time", null)}>
                Clear
              </Button>
            )}
          </div>
        </Field>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium">Colour</legend>
          <div className="flex flex-wrap gap-2.5">
            {ROUTINE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Colour ${c}`}
                aria-pressed={draft.color === c}
                onClick={() => set("color", c)}
                className={`size-9 rounded-full ring-offset-2 ring-offset-paper ${draft.color === c ? "ring-2 ring-ink" : ""}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </fieldset>

        {sessions.length > 0 && (
          <Field label="Session">
            <select
              value={draft.session_id ?? ""}
              onChange={(e) => set("session_id", e.target.value || null)}
              className="min-h-12 rounded-xl border border-line bg-surface px-3 text-base text-ink"
            >
              <option value="">No session</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        )}

        <ErrorLine text={save.isError ? errorText(save.error) : archive.isError ? errorText(archive.error) : null} />
        <Button type="submit" disabled={!valid || save.isPending}>
          {save.isPending ? "Saving…" : existing ? "Save changes" : "Add routine"}
        </Button>
        {existing && (
          <Button
            variant="danger"
            disabled={archive.isPending}
            onClick={() => {
              if (window.confirm(`Archive "${existing.name}"? Its history stays in your stats.`)) archive.mutate();
            }}
          >
            Archive routine
          </Button>
        )}
      </form>
    </Screen>
  );
}
