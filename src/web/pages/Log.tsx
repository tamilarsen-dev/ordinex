import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useCallback, useState } from "react";
import { Button, ErrorLine, Icon, Loading, Menu, MenuItem, Screen, StatusTag, Tag, Th } from "../components/ui";
import { api, errorText } from "../lib/api";
import { applyCell, cellTone, MODE_TAG } from "../lib/log";
import { weekOf } from "../lib/plan";
import { keys, usePlan, useStats } from "../lib/queries";
import { percent, STATUS_ORDER } from "../lib/status";
import { formatShortDay, weekdayOf } from "../lib/today";
import type { CheckinValue, LogDay, StatRoutine, Stats } from "../lib/types";

type View = "table" | "grid";
type Edit = { routine: StatRoutine; date: string; value: CheckinValue | null; anchor: HTMLElement };

const RANGES = [28, 90] as const;

export default function Log() {
  const [view, setView] = useState<View>("table");
  const [days, setDays] = useState<(typeof RANGES)[number]>(28);
  const stats = useStats(days);
  const plan = usePlan();

  return (
    <Screen wide icon="table" title="Log">
      <p className="-mt-3 text-sm text-muted">Every day, every routine. Tap a cell to fix a past day.</p>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line">
        <div role="tablist" aria-label="View" className="flex">
          {(
            [
              ["table", "Table", "table"],
              ["grid", "Heatmap", "grid"],
            ] as const
          ).map(([v, label, icon]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`relative inline-flex min-h-10 items-center gap-1.5 px-2 text-sm transition-colors ${
                view === v ? "font-medium text-ink" : "text-muted hover:text-ink"
              }`}
            >
              <Icon name={icon} className="size-4" />
              {label}
              {view === v && (
                <motion.span
                  layoutId="log-view"
                  className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-ink"
                  transition={{ type: "spring", stiffness: 520, damping: 40 }}
                  aria-hidden
                />
              )}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 pb-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={days === r}
              onClick={() => setDays(r)}
              className={`relative min-h-8 rounded-md px-2 text-sm transition-colors ${days === r ? "font-medium text-ink" : "text-muted hover:text-ink"}`}
            >
              {days === r && (
                <motion.span
                  layoutId="log-range"
                  className="absolute inset-0 rounded-md bg-hover"
                  transition={{ type: "spring", stiffness: 520, damping: 40 }}
                  aria-hidden
                />
              )}
              <span className="relative">{r} days</span>
            </button>
          ))}
        </div>
      </div>

      {stats.isPending ? (
        <Loading />
      ) : stats.isError ? (
        <div className="flex flex-col items-start gap-2">
          <ErrorLine text={errorText(stats.error)} />
          <Button variant="quiet" onClick={() => void stats.refetch()}>
            Try again
          </Button>
        </div>
      ) : stats.data.routines.length === 0 ? (
        <p className="text-sm text-muted">No routines yet. Add one on the Routines page and its days show up here.</p>
      ) : view === "table" ? (
        <LogTable stats={stats.data} days={days} weekFor={(d) => weekOf(plan.data, d)} />
      ) : (
        <Heatmap stats={stats.data} />
      )}
    </Screen>
  );
}

function LogTable({ stats, days, weekFor }: { stats: Stats; days: number; weekFor: (date: string) => number | null }) {
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Edit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const close = useCallback(() => setEdit(null), []);
  const key = [...keys.stats, days];

  const save = useMutation({
    mutationFn: (v: { routine: StatRoutine; date: string; value: CheckinValue }) =>
      api("/checkins", { method: "PUT", body: { routine_id: v.routine.id, date: v.date, value: v.value, source: "app" } }),
    onMutate: async (v) => {
      setError(null);
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Stats>(key);
      if (previous) qc.setQueryData(key, applyCell(previous, v.routine.id, v.date, v.value));
      return { previous };
    },
    onError: (err, v, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
      setError(`${v.routine.name}, ${formatShortDay(v.date)}: ${errorText(err)}`);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: keys.stats });
      void qc.invalidateQueries({ queryKey: keys.today });
    },
  });

  // Newest day first, like a log.
  const rows = stats.days.map((day, i) => ({ day, i })).reverse();

  return (
    <section className="flex flex-col gap-2">
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className="w-max min-w-full border-collapse text-sm">
          <thead>
            <tr>
              <Th icon="calendar" className="sticky left-0 z-[1] min-w-[7.5rem] bg-paper">
                Date
              </Th>
              <Th icon="flag">Week</Th>
              <Th icon="moon">Check-in</Th>
              {stats.routines.map((r) => (
                <th key={r.id} scope="col" className="h-9 border-b border-l border-line px-2 text-left text-sm font-normal whitespace-nowrap text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ backgroundColor: r.color }} aria-hidden />
                    <span className={r.archived ? "line-through" : ""}>{r.name}</span>
                  </span>
                </th>
              ))}
              <Th icon="target" className="border-l border-line">
                Tomorrow's target
              </Th>
              <Th icon="text">Note</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ day, i }) => (
              <DayRow
                key={day.date}
                day={day}
                isToday={day.date === stats.to}
                week={weekFor(day.date)}
                routines={stats.routines}
                index={i}
                onEdit={(routine, value, anchor) => setEdit({ routine, date: day.date, value, anchor })}
              />
            ))}
          </tbody>
          <tfoot>
            <FootRow label="Last 7 days" stats={stats} pick={(r) => r.consistency_7} />
            <FootRow label="Last 28 days" stats={stats} pick={(r) => r.consistency_28} reviews />
          </tfoot>
        </table>
      </div>
      <p className="text-xs text-muted">
        Consistency = done or minimum, out of scheduled days that weren't off. A missed day never resets anything.
      </p>
      <ErrorLine text={error} />

      {edit && (
        <Menu anchor={edit.anchor} onClose={close} label={`${edit.routine.name}, ${formatShortDay(edit.date)}`}>
          {STATUS_ORDER.map((v) => (
            <MenuItem
              key={v}
              selected={edit.value === v}
              onSelect={() => {
                save.mutate({ routine: edit.routine, date: edit.date, value: v });
                setEdit(null);
              }}
            >
              <StatusTag value={v} />
            </MenuItem>
          ))}
        </Menu>
      )}
    </section>
  );
}

function DayRow({
  day,
  isToday,
  week,
  routines,
  index,
  onEdit,
}: {
  day: LogDay;
  isToday: boolean;
  week: number | null;
  routines: StatRoutine[];
  index: number;
  onEdit: (routine: StatRoutine, value: CheckinValue | null, anchor: HTMLElement) => void;
}) {
  const weekend = weekdayOf(day.date) >= 5;
  const mode = day.off ? MODE_TAG.offMode : day.review ? MODE_TAG[day.review.mode] : null;
  return (
    <tr className={`group hover:bg-hover/60 [&>*]:border-b [&>*]:border-line ${day.off ? "text-muted" : ""}`}>
      <th scope="row" className="sticky left-0 z-[1] bg-paper px-2 text-left font-normal whitespace-nowrap group-hover:bg-hover">
        <span className={`tnum ${weekend ? "text-muted" : ""}`}>{formatShortDay(day.date)}</span>
        {isToday && (
          <span className="ml-1.5">
            <Tag tone="blue">Today</Tag>
          </span>
        )}
      </th>
      <td className="px-2 whitespace-nowrap text-muted tnum">{week ? `Week ${week}` : ""}</td>
      <td className="px-2 whitespace-nowrap">{mode ? <Tag tone={mode.tone}>{mode.label}</Tag> : null}</td>
      {routines.map((r) => {
        const cell = r.cells[index]!;
        const editable = !r.archived && (cell.scheduled || cell.value !== null);
        return (
          <td key={r.id} className="border-l border-line px-1">
            {editable ? (
              <button
                type="button"
                aria-haspopup="menu"
                aria-label={`${r.name}, ${formatShortDay(day.date)}: ${cell.value ?? "empty"}. Change`}
                onClick={(e) => onEdit(r, cell.value, e.currentTarget)}
                className="flex min-h-9 w-full min-w-[6.5rem] items-center rounded-md px-1 hover:bg-hover"
              >
                {cell.value ? <StatusTag value={cell.value} /> : <span className="text-sm text-faint">{isToday ? "" : "Empty"}</span>}
              </button>
            ) : (
              <span className="flex min-h-9 min-w-[6.5rem] items-center px-1" aria-label="Not scheduled">
                {cell.value ? <StatusTag value={cell.value} /> : null}
              </span>
            )}
          </td>
        );
      })}
      <td className="max-w-[16rem] border-l border-line px-2">
        <span className="block truncate">{day.review?.tomorrow_target ?? ""}</span>
      </td>
      <td className="max-w-[18rem] px-2">
        <span className="block truncate text-muted">{day.review?.note ?? ""}</span>
      </td>
    </tr>
  );
}

function FootRow({
  label,
  stats,
  pick,
  reviews = false,
}: {
  label: string;
  stats: Stats;
  pick: (r: StatRoutine) => number | null;
  reviews?: boolean;
}) {
  return (
    <tr>
      <th scope="row" className="sticky left-0 z-[1] h-9 bg-paper px-2 text-left text-xs font-normal whitespace-nowrap text-muted">
        {label}
      </th>
      <td />
      <td className="px-2 text-xs whitespace-nowrap text-muted tnum">
        {reviews && stats.reviews.total > 0 ? `${stats.reviews.done} of ${stats.reviews.total} reviewed` : ""}
      </td>
      {stats.routines.map((r) => (
        <td key={r.id} className="border-l border-line px-2 text-xs whitespace-nowrap tnum">
          <span className="text-muted">Consistency </span>
          <span className="font-semibold">{percent(pick(r))}</span>
        </td>
      ))}
      <td className="border-l border-line" />
      <td />
    </tr>
  );
}

/** 90-day view: one strip per routine, columns are weeks, rows Mon..Sun. */
function Heatmap({ stats }: { stats: Stats }) {
  const SIZE = 13;
  const GAP = 3;
  // Pad the start so each column is one Monday-to-Sunday week.
  const lead = weekdayOf(stats.from);
  const weeks = Math.ceil((lead + stats.days.length) / 7);
  const width = weeks * (SIZE + GAP);
  const height = 7 * (SIZE + GAP);

  return (
    <section className="flex flex-col gap-6">
      {stats.routines.map((r) => (
        <div key={r.id} className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="flex items-center gap-2 text-sm font-medium">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: r.color }} aria-hidden />
              <span className={r.archived ? "text-muted line-through" : ""}>{r.name}</span>
            </h3>
            <p className="text-xs text-muted tnum">
              7 days <span className="font-semibold text-ink">{percent(r.consistency_7)}</span>
              <span className="mx-2 text-faint">/</span>
              28 days <span className="font-semibold text-ink">{percent(r.consistency_28)}</span>
            </p>
          </div>
          <div className="overflow-x-auto">
            <svg
              width={width}
              height={height}
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`${r.name}: last ${stats.days.length} days`}
            >
              {r.cells.map((c, i) => {
                const slot = lead + i;
                const tone = cellTone(c, r.color);
                return (
                  <rect
                    key={c.date}
                    x={Math.floor(slot / 7) * (SIZE + GAP)}
                    y={(slot % 7) * (SIZE + GAP)}
                    width={SIZE}
                    height={SIZE}
                    rx={2.5}
                    fill={tone.fill}
                    stroke={c.date === stats.to ? "var(--ink)" : tone.stroke}
                    strokeWidth={c.date === stats.to ? 1.5 : 1}
                    // Weeks appear left to right when the heatmap opens (index.css, off for reduced motion).
                    className="heat-cell"
                    style={{ animationDelay: `${Math.floor(slot / 7) * 14}ms` }}
                  >
                    <title>{`${formatShortDay(c.date)}: ${tone.label}`}</title>
                  </rect>
                );
              })}
            </svg>
          </div>
        </div>
      ))}
      <Legend />
    </section>
  );
}

function Legend() {
  const items = [
    { label: "Done", style: { backgroundColor: "var(--ink)" } },
    { label: "Minimum", style: { backgroundColor: "color-mix(in srgb, var(--ink) 40%, transparent)" } },
    { label: "Missed or empty", style: { backgroundColor: "var(--line)" } },
    { label: "Off", style: { backgroundColor: "var(--tag-gray)", outline: "1px dashed var(--faint)", outlineOffset: "-1px" } },
    { label: "Not scheduled", style: { border: "1px solid var(--line)" } },
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted" aria-label="Legend">
      {items.map((it) => (
        <li key={it.label} className="flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-[2.5px]" style={it.style} aria-hidden />
          {it.label}
        </li>
      ))}
      <li className="text-faint">Colours follow each routine.</li>
    </ul>
  );
}
