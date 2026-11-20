import { motion, useReducedMotion } from "motion/react";
import { useRef } from "react";
import { readableOn, withAlpha } from "../lib/color";
import type { CheckinValue, TodayRoutine } from "../lib/types";

const LONG_PRESS_MS = 450;
const MOVE_TOLERANCE_PX = 10;

const STATUS: Record<CheckinValue, string> = { full: "Done", minimum: "Minimum", missed: "Missed", off: "Off" };

/**
 * The main control on Today. Tap = full (SPEC §5). Long-press (or right-click) opens the
 * other choices. A long-press never also counts as a tap, and the browser menu is suppressed.
 */
export function RoutinePill({
  routine,
  highlightMinimum,
  onTap,
  onMore,
}: {
  routine: TodayRoutine;
  highlightMinimum: boolean;
  onTap: () => void;
  onMore: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const longPressed = useRef(false);

  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  const value = routine.checkin;
  const color = routine.color;
  const filled = value === "full";
  const text = filled ? readableOn(color) : undefined;

  const style: React.CSSProperties = {
    borderColor: value === "missed" ? undefined : color,
    borderStyle: value === "off" ? "dashed" : "solid",
    background: filled
      ? color
      : value === "minimum"
        ? `linear-gradient(90deg, ${withAlpha(color, 0.3)} 0 50%, transparent 50%)`
        : undefined,
    color: text,
  };

  const subtitle =
    value === "minimum" || (highlightMinimum && !value)
      ? `Minimum: ${routine.minimum_version}`
      : routine.full_version;

  return (
    <motion.button
      type="button"
      style={style}
      animate={filled && !reduceMotion ? { scale: [1, 1.03, 1] } : { scale: 1 }}
      transition={{ duration: 0.28, ease: "easeOut" }}
      aria-label={`${routine.name}: ${value ? STATUS[value] : "not done"}. Tap for done, hold for more.`}
      className={`flex min-h-[4.5rem] w-full touch-manipulation items-center gap-4 rounded-2xl border-2 px-5 text-left select-none ${
        value === "missed" ? "border-line text-muted" : ""
      } ${filled ? "" : "bg-surface"}`}
      onContextMenu={(e) => {
        e.preventDefault();
        clear();
        longPressed.current = true;
        onMore();
      }}
      onPointerDown={(e) => {
        longPressed.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        clear();
        timer.current = window.setTimeout(() => {
          longPressed.current = true;
          navigator.vibrate?.(15);
          onMore();
        }, LONG_PRESS_MS);
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE_PX) clear();
      }}
      onPointerUp={clear}
      onPointerCancel={clear}
      onPointerLeave={clear}
      onClick={() => {
        if (longPressed.current) {
          longPressed.current = false;
          return;
        }
        onTap();
      }}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-base font-semibold">{routine.name}</span>
        <span className={`truncate text-sm ${filled ? "opacity-85" : "text-muted"}`}>{subtitle}</span>
      </span>
      <span className="shrink-0 text-sm font-semibold" aria-hidden>
        {value === "full" ? (
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        ) : value ? (
          STATUS[value]
        ) : (
          <span className="block size-6 rounded-full border-2" style={{ borderColor: color }} />
        )}
      </span>
    </motion.button>
  );
}
