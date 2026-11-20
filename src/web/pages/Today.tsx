import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useCallback, useState } from "react";
import { Link } from "react-router";
import { Button, Checkbox, ErrorLine, Icon, Loading, Menu, MenuItem, Prop, Props, Screen, StatusTag, Tag, Th } from "../components/ui";
import { api, errorText } from "../lib/api";
import { keys, useToday } from "../lib/queries";
import { STATUS, STATUS_ORDER } from "../lib/status";
import { doneCount, formatDay, greeting, withCheckin } from "../lib/today";
import type { CheckinValue, Today as TodayData, TodayRoutine } from "../lib/types";

type CheckinVars = { routine: TodayRoutine; value: CheckinValue; date: string };

const HINT: Record<CheckinValue, (r: TodayRoutine) => string> = {
  full: (r) => r.full_version,
  minimum: (r) => r.minimum_version,
  missed: () => "Didn't happen today",
  off: () => "Doesn't count today",
};

export default function Today() {
  const today = useToday();
  const qc = useQueryClient();
  const [menu, setMenu] = useState<{
    routine: TodayRoutine;
    anchor: HTMLElement;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  const checkin = useMutation({
    mutationFn: ({ routine, value, date }: CheckinVars) =>
      api("/checkins", {
        method: "PUT",
        body: { routine_id: routine.id, value, date, source: "app" },
      }),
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
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: keys.today });
      void qc.invalidateQueries({ queryKey: keys.stats });
    },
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
  const sessionName = new Map(t.sessions.map((s) => [s.id, s.name]));

  return (
    <Screen wide icon="sun" crumb={`${greeting(t.time)}, ${t.name}`} title={formatDay(t.date)}>
      {t.identity && <blockquote className="border-l-[3px] border-ink pl-3.5 text-base leading-relaxed">{t.identity}</blockquote>}

      <Props>
        {week && (
          <Prop label="Week" icon="calendar">
            <Tag tone="blue">Week {week.week_no}</Tag>
            <span className="truncate">{week.title}</span>
          </Prop>
        )}
        <Prop label="Target" icon="target">
          {t.tomorrow_target ? <span className="font-medium">{t.tomorrow_target}</span> : <span className="text-faint">Empty</span>}
        </Prop>
        <Prop label="Done" icon="check">
          <span className="tnum">
            {done} of {t.routines.length}
          </span>
          {t.routines.length > 0 && done < t.routines.length && <Progress value={done / t.routines.length} />}
          {t.routines.length > 0 && done === t.routines.length && (
            <motion.span
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
            >
              <Tag tone="green">All done</Tag>
            </motion.span>
          )}
        </Prop>
        <Prop label="Check-in" icon="moon">
          {t.review_done ? (
            <>
              <Tag tone="green">Saved</Tag>
              <Link to="/checkin" className="text-muted underline decoration-line underline-offset-4 hover:text-ink">
                Edit
              </Link>
            </>
          ) : t.checkin_open ? (
            <Link to="/checkin" className="font-medium text-act hover:underline">
              Start evening check-in
            </Link>
          ) : (
            <span className="text-faint">Opens in the evening</span>
          )}
        </Prop>
      </Props>

      {t.is_off && <Callout icon="moon">Off today. Reminders are paused and today doesn't count in your stats.</Callout>}
      {!t.is_off && missed.size > 0 && (
        <Callout icon="flag">Yesterday slipped. Today, just the minimum is enough. It's highlighted below.</Callout>
      )}

      <section aria-labelledby="routines-title" className="flex flex-col gap-1">
        <div className="flex items-center gap-2 pb-1">
          <h2 id="routines-title" className="text-base font-semibold">
            Routines
          </h2>
          <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-sm text-muted">
            <Icon name="table" className="size-3.5" />
            Today
          </span>
        </div>

        {t.routines.length === 0 ? (
          <div className="flex flex-col items-start gap-2 border-t border-line py-6">
            <p className="text-sm text-muted">Nothing scheduled today.</p>
            <Link to="/routines/new" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
              <Icon name="plus" className="size-4" /> New routine
            </Link>
          </div>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {/* On a phone only checkbox, name and status show; the minimum sits under the name. */}
            <table className="w-full border-collapse text-sm sm:min-w-[40rem]">
              <thead>
                <tr>
                  <Th className="sticky left-0 z-[1] w-10 bg-paper px-0">
                    <span className="sr-only">Done</span>
                  </Th>
                  <Th icon="text" className="sticky left-10 z-[1] bg-paper">
                    Name
                  </Th>
                  <Th icon="status">Status</Th>
                  <Th icon="text" className="hidden sm:table-cell">
                    Minimum
                  </Th>
                  <Th icon="clock" className="hidden sm:table-cell">
                    Time
                  </Th>
                  <Th icon="tag" className="hidden sm:table-cell">
                    Session
                  </Th>
                </tr>
              </thead>
              <tbody>
                {t.routines.map((r) => {
                  const highlight = missed.has(r.id) && !r.checkin;
                  return (
                    <tr key={r.id} className="group hover:bg-hover/60 [&>*]:border-b [&>*]:border-line">
                      <td className="sticky left-0 z-[1] w-10 bg-paper group-hover:bg-hover">
                        <Checkbox
                          checked={r.checkin === "full"}
                          partial={r.checkin !== null && r.checkin !== "full"}
                          label={`${r.name}: mark done`}
                          color={r.color}
                          // Empty or partial → done in one tap. Already done → choose another status.
                          onChange={(box) => (r.checkin === "full" ? setMenu({ routine: r, anchor: box }) : save(r, "full"))}
                        />
                      </td>
                      <td className="sticky left-10 z-[1] bg-paper px-2 py-1.5 group-hover:bg-hover sm:max-w-[11rem]">
                        <span className="flex items-center gap-2">
                          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: r.color }} aria-hidden />
                          <span className="truncate font-medium">{r.name}</span>
                          {r.time && <span className="text-xs text-faint tnum sm:hidden">{r.time}</span>}
                        </span>
                        <span
                          className={`mt-0.5 block truncate pl-4.5 text-xs sm:hidden ${highlight ? "font-medium text-tag-yellow-ink" : "text-muted"}`}
                        >
                          {highlight ? `Just the minimum: ${r.minimum_version}` : r.minimum_version}
                        </span>
                      </td>
                      <td className="px-1">
                        <button
                          type="button"
                          aria-haspopup="menu"
                          aria-label={`${r.name} status: ${r.checkin ? STATUS[r.checkin].label : "empty"}. Change`}
                          className="flex min-h-10 w-full min-w-[5.5rem] items-center rounded-md px-1 hover:bg-hover"
                          onClick={(e) => setMenu({ routine: r, anchor: e.currentTarget })}
                        >
                          <StatusTag value={r.checkin} />
                        </button>
                      </td>
                      <td className="hidden max-w-[16rem] px-2 sm:table-cell">
                        {highlight ? (
                          <Tag tone="yellow">{r.minimum_version}</Tag>
                        ) : (
                          <span className="block truncate text-muted">{r.minimum_version}</span>
                        )}
                      </td>
                      <td className="hidden px-2 whitespace-nowrap text-muted tnum sm:table-cell">{r.time ?? ""}</td>
                      <td className="hidden px-2 whitespace-nowrap sm:table-cell">
                        {r.session_id && sessionName.get(r.session_id) ? <Tag>{sessionName.get(r.session_id)}</Tag> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="px-2 pt-1 text-xs text-muted">Tick the box when it's done. Tap Status for minimum, missed or off.</p>
        <ErrorLine text={error} />
      </section>

      {t.checkin_open && !t.review_done && (
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 px-4 pb-3 md:hidden">
          <Link
            to="/checkin"
            className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-act text-sm font-medium text-act-ink shadow-[0_6px_20px_-8px_rgba(15,15,15,0.35)]"
          >
            <Icon name="moon" className="size-4" />
            Start evening check-in
          </Link>
        </div>
      )}

      {menu && (
        <Menu anchor={menu.anchor} onClose={closeMenu} label={`${menu.routine.name} status`}>
          {STATUS_ORDER.map((v) => (
            <MenuItem
              key={v}
              selected={menu.routine.checkin === v}
              hint={HINT[v](menu.routine)}
              onSelect={() => {
                save(menu.routine, v);
                setMenu(null);
              }}
            >
              <StatusTag value={v} />
            </MenuItem>
          ))}
        </Menu>
      )}
    </Screen>
  );
}

function Progress({ value }: { value: number }) {
  return (
    <span className="ml-1 inline-block h-1.5 w-24 overflow-hidden rounded-full bg-line" aria-hidden>
      <motion.span
        className="block h-full rounded-full bg-tag-green-ink"
        initial={false}
        animate={{ width: `${Math.round(value * 100)}%` }}
        transition={{ type: "spring", stiffness: 260, damping: 30 }}
      />
    </span>
  );
}

export function Callout({ icon, children }: { icon: Parameters<typeof Icon>[0]["name"]; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-md bg-hover px-4 py-3 text-sm">
      <Icon name={icon} className="mt-0.5 size-4 shrink-0 text-muted" />
      <p>{children}</p>
    </div>
  );
}
