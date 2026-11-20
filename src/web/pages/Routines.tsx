import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Reorder, useDragControls } from "motion/react";
import { useState } from "react";
import { Link } from "react-router";
import { Button, ErrorLine, Loading, Screen, Section, TextInput } from "../components/ui";
import { api, errorText } from "../lib/api";
import { keys, useRoutines, useSessions } from "../lib/queries";
import { sortChanges } from "../lib/reorder";
import { daysLabel } from "../lib/routine";
import type { Routine, Session } from "../lib/types";

export default function Routines() {
  const routines = useRoutines();
  const sessions = useSessions();
  const qc = useQueryClient();
  // While dragging, the local order wins; after saving it falls back to the server's order.
  const [dragOrder, setDragOrder] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saveOrder = useMutation({
    mutationFn: async (ids: string[]) => {
      const changes = sortChanges(routines.data ?? [], ids);
      await Promise.all(changes.map((c) => api(`/routines/${c.id}`, { method: "PATCH", body: { sort: c.sort } })));
    },
    onError: (err) => setError(errorText(err)),
    onSettled: async () => {
      await qc.invalidateQueries({ queryKey: keys.routines });
      setDragOrder(null);
      void qc.invalidateQueries({ queryKey: keys.today });
    },
  });

  if (routines.isPending || sessions.isPending) return <Loading />;
  if (routines.isError) return <Screen title="Routines"><ErrorLine text={errorText(routines.error)} /></Screen>;

  const order = dragOrder ?? routines.data.map((r) => r.id);
  const byId = new Map(routines.data.map((r) => [r.id, r]));
  const sessionName = new Map((sessions.data ?? []).map((s) => [s.id, s.name]));

  return (
    <Screen
      title="Routines"
      action={
        <Link to="/routines/new" className="flex min-h-11 items-center rounded-2xl bg-act px-4 text-sm font-semibold text-act-ink">
          Add routine
        </Link>
      }
    >
      {routines.data.length === 0 ? (
        <p className="text-base text-muted">No routines yet. Add the first one: something small you want to do most days.</p>
      ) : (
        <>
          <p className="text-sm text-muted">Hold the handle and drag to change the order on Today.</p>
          <Reorder.Group axis="y" values={order} onReorder={setDragOrder} className="flex flex-col divide-y divide-line">
            {order.map((id) => {
              const r = byId.get(id);
              return r ? (
                <RoutineRow
                  key={id}
                  routine={r}
                  sessionName={r.session_id ? sessionName.get(r.session_id) : undefined}
                  onDrop={() => saveOrder.mutate(order)}
                />
              ) : null;
            })}
          </Reorder.Group>
        </>
      )}
      <ErrorLine text={error} />
      <Sessions sessions={sessions.data ?? []} />
    </Screen>
  );
}

function RoutineRow({ routine, sessionName, onDrop }: { routine: Routine; sessionName?: string; onDrop: () => void }) {
  const controls = useDragControls();
  return (
    <Reorder.Item value={routine.id} dragListener={false} dragControls={controls} onDragEnd={onDrop} className="flex items-center gap-3 bg-paper py-3">
      <span className="size-3.5 shrink-0 rounded-full" style={{ backgroundColor: routine.color }} aria-hidden />
      <Link to={`/routines/${routine.id}`} className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-base font-semibold">{routine.name}</span>
        <span className="truncate text-sm text-muted">
          {daysLabel(routine.days)}
          {routine.time ? `, ${routine.time}` : ""}
          {sessionName ? `, ${sessionName}` : ""}
        </span>
      </Link>
      <button
        type="button"
        aria-label={`Drag to reorder ${routine.name}`}
        className="flex size-11 touch-none items-center justify-center text-muted"
        onPointerDown={(e) => controls.start(e)}
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
          <circle cx="9" cy="7" r="1.6" />
          <circle cx="15" cy="7" r="1.6" />
          <circle cx="9" cy="12" r="1.6" />
          <circle cx="15" cy="12" r="1.6" />
          <circle cx="9" cy="17" r="1.6" />
          <circle cx="15" cy="17" r="1.6" />
        </svg>
      </button>
    </Reorder.Item>
  );
}

/** Sessions group routines for the evening check-in (step 1). */
function Sessions({ sessions }: { sessions: Session[] }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: keys.sessions });
    void qc.invalidateQueries({ queryKey: keys.routines });
    void qc.invalidateQueries({ queryKey: keys.today });
  };
  const add = useMutation({
    mutationFn: () => api("/sessions", { method: "POST", body: { name: name.trim() } }),
    onSuccess: () => {
      setName("");
      refresh();
    },
    onError: (e) => setError(errorText(e)),
  });
  const rename = useMutation({
    mutationFn: (s: { id: string; name: string }) => api(`/sessions/${s.id}`, { method: "PATCH", body: { name: s.name } }),
    onSuccess: refresh,
    onError: (e) => setError(errorText(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/sessions/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
    onError: (e) => setError(errorText(e)),
  });

  return (
    <Section title="Sessions">
      <p className="text-sm text-muted">Sessions group routines. In the evening check-in you mark which sessions you finished.</p>
      <ul className="flex flex-col divide-y divide-line">
        {sessions.map((s) => (
          <li key={s.id} className="flex items-center gap-2 py-2">
            <TextInput
              defaultValue={s.name}
              aria-label="Session name"
              className="flex-1"
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== s.name) rename.mutate({ id: s.id, name: v });
              }}
            />
            <Button
              variant="danger"
              onClick={() => {
                if (window.confirm(`Delete "${s.name}"? Its routines stay, without a session.`)) remove.mutate(s.id);
              }}
            >
              Delete
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) add.mutate();
        }}
      >
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="New session name" className="flex-1" maxLength={60} />
        <Button type="submit" variant="quiet" disabled={!name.trim() || add.isPending}>
          Add
        </Button>
      </form>
      <ErrorLine text={error} />
    </Section>
  );
}
