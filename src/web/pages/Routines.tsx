import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Reorder, useDragControls } from "motion/react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button, ErrorLine, Icon, Loading, Screen, Section, Tag, TextInput, Th } from "../components/ui";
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
      void qc.invalidateQueries({ queryKey: keys.stats });
    },
  });

  if (routines.isPending || sessions.isPending) return <Loading />;
  if (routines.isError) return <Screen title="Routines"><ErrorLine text={errorText(routines.error)} /></Screen>;

  const order = dragOrder ?? routines.data.map((r) => r.id);
  const byId = new Map(routines.data.map((r) => [r.id, r]));
  const sessionName = new Map((sessions.data ?? []).map((s) => [s.id, s.name]));

  return (
    <Screen wide icon="list" title="Routines">
      <p className="-mt-3 text-sm text-muted">What you want to do, and the smallest version that still counts.</p>

      <section className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 border-b border-line pb-1">
          <span className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium">
            <Icon name="table" className="size-4" />
            All routines
          </span>
          <Link
            to="/routines/new"
            className="inline-flex min-h-8 items-center gap-1 rounded-md bg-act px-2.5 text-sm font-medium text-act-ink hover:brightness-105"
          >
            <Icon name="plus" className="size-4" />
            New
          </Link>
        </div>

        {routines.data.length === 0 ? (
          <p className="py-6 text-sm text-muted">No routines yet. Add the first one: something small you want to do most days.</p>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[46rem] border-collapse text-sm">
              <thead>
                <tr>
                  <Th className="w-9 px-0">
                    <span className="sr-only">Order</span>
                  </Th>
                  <Th icon="text">Name</Th>
                  <Th icon="tag">Session</Th>
                  <Th icon="repeat">Days</Th>
                  <Th icon="clock">Time</Th>
                  <Th icon="text">Full</Th>
                  <Th icon="text">Minimum</Th>
                </tr>
              </thead>
              <Reorder.Group as="tbody" axis="y" values={order} onReorder={setDragOrder}>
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
            </table>
          </div>
        )}
        <p className="px-1 pt-1 text-xs text-muted">Drag the handle to change the order on Today. Open a row to edit it.</p>
        <ErrorLine text={error} />
      </section>

      <Sessions sessions={sessions.data ?? []} />
    </Screen>
  );
}

function RoutineRow({ routine, sessionName, onDrop }: { routine: Routine; sessionName?: string; onDrop: () => void }) {
  const controls = useDragControls();
  const navigate = useNavigate();
  const open = () => navigate(`/routines/${routine.id}`);
  return (
    <Reorder.Item
      as="tr"
      value={routine.id}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      className="group relative cursor-pointer border-b border-line bg-paper hover:bg-hover/60"
      onClick={open}
    >
      <td className="w-9 px-0" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          aria-label={`Drag to reorder ${routine.name}`}
          className="flex size-9 touch-none items-center justify-center rounded-md text-faint hover:bg-hover hover:text-muted"
          onPointerDown={(e) => controls.start(e)}
        >
          <Icon name="drag" className="size-4" />
        </button>
      </td>
      <td className="max-w-[12rem] px-2">
        <Link to={`/routines/${routine.id}`} className="flex min-h-10 items-center gap-2 font-medium" onClick={(e) => e.stopPropagation()}>
          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: routine.color }} aria-hidden />
          <span className="truncate underline decoration-transparent underline-offset-4 group-hover:decoration-line">{routine.name}</span>
        </Link>
      </td>
      <td className="px-2 whitespace-nowrap">{sessionName ? <Tag>{sessionName}</Tag> : null}</td>
      <td className="px-2 whitespace-nowrap text-muted">{daysLabel(routine.days)}</td>
      <td className="px-2 whitespace-nowrap text-muted tnum">{routine.time ?? ""}</td>
      <td className="max-w-[14rem] px-2">
        <span className="block truncate">{routine.full_version}</span>
      </td>
      <td className="max-w-[14rem] px-2">
        <span className="block truncate text-muted">{routine.minimum_version}</span>
      </td>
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
      <ul className="flex flex-col">
        {sessions.map((s) => (
          <li key={s.id} className="flex items-center gap-2 border-b border-line py-0.5">
            <Icon name="tag" className="ml-1 size-4 shrink-0 text-faint" />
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
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="+ New session" className="flex-1" maxLength={60} aria-label="New session name" />
        <Button type="submit" variant="quiet" disabled={!name.trim() || add.isPending}>
          Add
        </Button>
      </form>
      <ErrorLine text={error} />
    </Section>
  );
}
