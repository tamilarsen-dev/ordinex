import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button, ErrorLine, Field, Icon, Loading, Props, Screen, SelectInput, TextInput } from "../components/ui";
import { api, errorText } from "../lib/api";
import { ROUTINE_COLORS } from "../lib/color";
import { keys, useRoutines, useSessions } from "../lib/queries";
import { DAY_SHORT, routineDraft, type RoutineDraft } from "../lib/routine";
import type { Routine } from "../lib/types";

type Draft = RoutineDraft;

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
  const [draft, setDraft] = useState<Draft>(() => (existing ? routineDraft(existing) : { ...EMPTY, session_id: sessions[0]?.id ?? null }));
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const done = () => {
    void qc.invalidateQueries({ queryKey: keys.routines });
    void qc.invalidateQueries({ queryKey: keys.today });
    void qc.invalidateQueries({ queryKey: keys.stats });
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
      crumb={
        <span className="flex items-center gap-1">
          <Link to="/routines" className="hover:text-ink">
            Routines
          </Link>
          <Icon name="chevron" className="size-3.5 text-faint" />
          <span className="truncate text-ink">{existing ? existing.name : "New routine"}</span>
        </span>
      }
      action={
        <Button variant="ghost" className="min-h-8" onClick={() => navigate("/routines")}>
          Cancel
        </Button>
      }
    >
      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) save.mutate();
        }}
      >
        <div className="flex items-center gap-3">
          <span className="size-4 shrink-0 rounded-full" style={{ backgroundColor: draft.color }} aria-hidden />
          <input
            value={draft.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder="Untitled"
            maxLength={60}
            required
            aria-label="Name"
            className="w-full bg-transparent text-xl font-bold tracking-tight placeholder:text-faint focus:outline-none"
          />
        </div>

        <Props>
          <Field label="Full version" icon="check" hint="What a good day looks like.">
            <TextInput value={draft.full_version} onChange={(e) => set("full_version", e.target.value)} placeholder="1 medium problem" maxLength={200} required />
          </Field>
          <Field label="Minimum" icon="flag" hint="So small you can do it on a bad day. Under 2 minutes is ideal.">
            <TextInput value={draft.minimum_version} onChange={(e) => set("minimum_version", e.target.value)} placeholder="1 easy problem" maxLength={200} required />
          </Field>
          <Field label="Who this makes you" icon="user" hint="Optional. Read it as “I am someone who…”.">
            <TextInput value={draft.identity} onChange={(e) => set("identity", e.target.value)} placeholder="Empty" maxLength={200} />
          </Field>
          <Field label="After what" icon="repeat" hint="Optional. The cue that comes right before it.">
            <TextInput value={draft.after_what} onChange={(e) => set("after_what", e.target.value)} placeholder="Empty" maxLength={200} />
          </Field>
          <Field label="Where" icon="pin">
            <TextInput value={draft.place} onChange={(e) => set("place", e.target.value)} placeholder="Empty" maxLength={200} />
          </Field>
          {sessions.length > 0 && (
            <Field label="Session" icon="tag">
              <SelectInput value={draft.session_id ?? ""} onChange={(e) => set("session_id", e.target.value || null)}>
                <option value="">No session</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </SelectInput>
            </Field>
          )}
          <Field label="Reminder time" icon="clock" hint="Leave empty for no reminder of its own.">
            <span className="flex items-center gap-1">
              <TextInput type="time" value={draft.time ?? ""} onChange={(e) => set("time", e.target.value || null)} className="w-36" />
              {draft.time && (
                <Button variant="ghost" className="min-h-8" onClick={() => set("time", null)}>
                  Clear
                </Button>
              )}
            </span>
          </Field>
          <div role="group" aria-labelledby="days-label" className="grid grid-cols-[minmax(7.5rem,10rem)_1fr] items-start gap-x-2">
            <span id="days-label" className="flex min-h-9 items-center gap-1.5 text-sm text-muted">
              <Icon name="calendar" className="size-4 text-faint" />
              Days
            </span>
            <span className="flex flex-col gap-1 py-1">
              <span className="flex flex-wrap gap-1">
                {DAY_SHORT.map((d, i) => {
                  const on = draft.days[i] === "1";
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set("days", draft.days.slice(0, i) + (on ? "0" : "1") + draft.days.slice(i + 1))}
                      className={`min-h-8 min-w-11 rounded-[4px] px-1.5 text-sm ${on ? "bg-tag-blue text-tag-blue-ink" : "text-faint hover:bg-hover"}`}
                    >
                      {d}
                    </button>
                  );
                })}
              </span>
              {!draft.days.includes("1") && <span className="px-1 text-xs text-tag-red-ink">Pick at least one day.</span>}
            </span>
          </div>
          <div role="group" aria-labelledby="colour-label" className="grid grid-cols-[minmax(7.5rem,10rem)_1fr] items-start gap-x-2">
            <span id="colour-label" className="flex min-h-9 items-center gap-1.5 text-sm text-muted">
              <Icon name="tag" className="size-4 text-faint" />
              Colour
            </span>
            <span className="flex flex-wrap gap-1.5 px-1 py-1.5">
              {ROUTINE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Colour ${c}`}
                  aria-pressed={draft.color === c}
                  onClick={() => set("color", c)}
                  className={`size-7 rounded-md ring-offset-2 ring-offset-paper ${draft.color === c ? "ring-2 ring-ink" : ""}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </span>
          </div>
        </Props>

        <ErrorLine text={save.isError ? errorText(save.error) : archive.isError ? errorText(archive.error) : null} />
        <div className="flex flex-wrap items-center gap-2">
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
        </div>
      </form>
    </Screen>
  );
}
