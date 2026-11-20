import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import {
  Bell,
  CalendarDays,
  Check,
  ChevronRight,
  CircleDot,
  Clock,
  Download,
  Flag,
  GripVertical,
  LayoutGrid,
  ListChecks,
  MapPin,
  Moon,
  Plus,
  Repeat2,
  Sheet,
  SlidersHorizontal,
  Sun,
  Tag as TagGlyph,
  Target,
  Type,
  User,
  type LucideIcon,
} from "lucide-react";
import { STATUS, type Tone } from "../lib/status";
import type { CheckinValue } from "../lib/types";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "quiet" | "danger" | "ghost";
};

export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  const look = {
    primary: "bg-act text-act-ink font-medium hover:brightness-105 active:brightness-95",
    quiet: "border border-line text-ink hover:bg-hover",
    danger: "text-tag-red-ink hover:bg-tag-red",
    ghost: "text-muted hover:bg-hover hover:text-ink",
  }[variant];
  return (
    <button
      type="button"
      className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md px-3.5 text-sm transition-colors disabled:opacity-40 ${look} ${className}`}
      {...props}
    />
  );
}

/**
 * A page: optional breadcrumb line, a large title, then content. Pages read like documents:
 * left-aligned, one column, tables may scroll sideways on small screens.
 */
export function Screen({
  title,
  children,
  action,
  crumb,
  icon,
  wide = false,
}: {
  title?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  crumb?: ReactNode;
  icon?: IconName;
  wide?: boolean;
}) {
  return (
    <main
      className={`mx-auto flex w-full flex-col gap-6 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-28 sm:px-10 md:pt-14 md:pb-16 ${
        wide ? "max-w-5xl" : "max-w-3xl"
      }`}
    >
      {(title || action || crumb) && (
        <header className="flex flex-col gap-3">
          {(crumb || action) && (
            <div className="flex min-h-8 items-center justify-between gap-4 text-sm text-muted">
              <div className="min-w-0 truncate">{crumb}</div>
              {action}
            </div>
          )}
          {icon && <Icon name={icon} className="size-10 text-faint" />}
          {/* A text title is the page heading; anything else (e.g. "Step 2 of 6") is a label above the step's own h1. */}
          {typeof title === "string" ? (
            <h1 className="text-xl leading-tight font-bold tracking-tight">{title}</h1>
          ) : (
            title && <div>{title}</div>
          )}
        </header>
      )}
      {children}
    </main>
  );
}

/**
 * A property row: grey label on the left, value on the right, like a database page's properties.
 * Children are the editor (input, select, toggle) or plain text.
 */
export function Field({ label, hint, icon, children }: { label: string; hint?: string; icon?: IconName; children: ReactNode }) {
  return (
    <label className="grid grid-cols-[minmax(7.5rem,10rem)_1fr] items-start gap-x-2">
      <span className="flex min-h-9 items-center gap-1.5 text-sm text-muted">
        {icon && <Icon name={icon} className="size-4 shrink-0 text-faint" />}
        <span className="truncate">{label}</span>
      </span>
      <span className="flex min-w-0 flex-col">
        {children}
        {hint && <span className="px-2 pt-0.5 pb-1 text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

/** Property rows stacked tightly, with a rule under them, like the top of a database page. */
export function Props({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-0.5 border-b border-line pb-4">{children}</div>;
}

/** Read-only property row. */
export function Prop({ label, icon, children }: { label: string; icon?: IconName; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(7.5rem,10rem)_1fr] items-start gap-x-2">
      <span className="flex min-h-9 items-center gap-1.5 text-sm text-muted">
        {icon && <Icon name={icon} className="size-4 shrink-0 text-faint" />}
        <span className="truncate">{label}</span>
      </span>
      <div className="flex min-h-9 min-w-0 flex-wrap items-center gap-1.5 px-2 text-sm">{children}</div>
    </div>
  );
}

/** Inline input: no box until hovered or focused, like editing a cell. `boxed` for standalone forms. */
export function TextInput(props: InputHTMLAttributes<HTMLInputElement> & { boxed?: boolean }) {
  const { className = "", boxed = false, ...rest } = props;
  return (
    <input
      {...rest}
      className={`min-h-9 w-full rounded-md px-2 text-sm text-ink placeholder:text-faint ${
        boxed ? "border border-line bg-paper focus:border-act" : "bg-transparent hover:bg-hover focus:bg-hover"
      } ${className}`}
    />
  );
}

export function SelectInput(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const { className = "", ...rest } = props;
  return <select {...rest} className={`min-h-9 w-full rounded-md bg-transparent px-1.5 text-sm text-ink hover:bg-hover ${className}`} />;
}

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3 border-b border-line pb-1.5">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="text-sm text-tag-red-ink">
      {text}
    </p>
  );
}

/** Shows only after 300 ms, so fast loads don't flash a spinner. */
export function Loading() {
  return (
    <div role="status" aria-label="Loading" className="mx-auto mt-24 w-fit animate-[appear_0.2s_ease-out_0.3s_both]">
      <div className="size-5 animate-spin rounded-full border-2 border-line border-t-muted" />
    </div>
  );
}

const TONE: Record<Tone, string> = {
  gray: "bg-tag-gray text-tag-gray-ink",
  green: "bg-tag-green text-tag-green-ink",
  yellow: "bg-tag-yellow text-tag-yellow-ink",
  red: "bg-tag-red text-tag-red-ink",
  blue: "bg-tag-blue text-tag-blue-ink",
};

/** A value tag, as in a select or multi-select property. */
export function Tag({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex h-6 max-w-full items-center truncate rounded-[4px] px-1.5 text-sm leading-none whitespace-nowrap ${TONE[tone]}`}
    >
      {children}
    </span>
  );
}

export function StatusTag({ value }: { value: CheckinValue | null }) {
  if (!value) return <span className="text-sm text-faint">Empty</span>;
  return <Tag tone={STATUS[value].tone}>{STATUS[value].label}</Tag>;
}

/** Toggle option used for sessions, days and topics: a tag that can be picked. */
export function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  /** Kept for callers that pass a routine colour; tags stay neutral. */
  color?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 text-sm transition-colors ${
        selected ? "border-transparent bg-tag-blue text-tag-blue-ink" : "border-line text-ink hover:bg-hover"
      }`}
    >
      {selected && <Icon name="check" className="size-3.5" />}
      {children}
    </button>
  );
}

/** Black or white, whichever reads better on a routine's own colour (WCAG relative luminance). */
export function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m?.[1]) return "#ffffff";
  const n = parseInt(m[1], 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return l > 0.4 ? "#1f1e1c" : "#ffffff";
}

/**
 * A checkbox cell. One tap toggles. Ticking is the moment the app rewards (law 4): the box fills
 * with the routine's own colour, gives a small spring, and the tick draws itself in.
 */
export function Checkbox({
  checked,
  onChange,
  label,
  partial = false,
  color,
}: {
  checked: boolean;
  /** Gets the box, so a caller can anchor a menu to it. */
  onChange: (box: HTMLElement) => void;
  label: string;
  /** Shown as a dash: something other than full was recorded. */
  partial?: boolean;
  /** The routine's colour; the box fills with it when checked. */
  color?: string;
}) {
  const fill = color ?? "var(--act)";
  const ink = color ? inkOn(color) : "var(--act-ink)";
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={partial ? "mixed" : checked}
      aria-label={label}
      onClick={(e) => onChange(e.currentTarget)}
      className="flex size-10 items-center justify-center rounded-md hover:bg-hover"
    >
      <motion.span
        className={`flex size-[1.125rem] items-center justify-center rounded-[5px] border ${
          checked ? "border-transparent" : partial ? "border-muted bg-hover text-muted" : "border-faint"
        }`}
        style={checked ? { backgroundColor: fill, color: ink } : undefined}
        initial={false}
        animate={checked ? { scale: [1, 0.82, 1.12, 1] } : { scale: 1 }}
        transition={{
          duration: 0.38,
          times: [0, 0.25, 0.65, 1],
          ease: "easeOut",
        }}
      >
        {checked ? (
          <svg
            viewBox="0 0 24 24"
            className="size-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth={3.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <motion.path
              d="M20 6 9 17l-5-5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.22, delay: 0.08, ease: "easeOut" }}
            />
          </svg>
        ) : partial ? (
          <span className="h-0.5 w-2 rounded bg-current" />
        ) : null}
      </motion.span>
    </button>
  );
}

/**
 * A floating option list anchored to a cell, like a select property's dropdown.
 * Closes on outside tap, Escape, scroll or resize.
 */
export function Menu({
  anchor,
  onClose,
  label,
  children,
}: {
  anchor: HTMLElement | null;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    up: boolean;
  } | null>(null);

  useLayoutEffect(() => {
    if (!anchor || !ref.current) return;
    const a = anchor.getBoundingClientRect();
    const m = ref.current.getBoundingClientRect();
    const below = a.bottom + 4;
    const up = below + m.height > window.innerHeight - 8;
    const top = up ? Math.max(8, a.top - m.height - 4) : below;
    const left = Math.min(Math.max(8, a.left), window.innerWidth - m.width - 8);
    setPos({ top, left, up });
  }, [anchor]);

  useEffect(() => {
    if (!anchor) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !anchor.contains(t)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onMove = () => onClose();
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [anchor, onClose]);

  if (!anchor) return null;
  return createPortal(
    // Grows out of the cell that opened it, so it's clear what the menu belongs to.
    <motion.div
      ref={ref}
      role="menu"
      aria-label={label}
      initial={{ opacity: 0, scale: 0.96, y: -4 }}
      animate={pos ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0 }}
      transition={{ type: "spring", stiffness: 520, damping: 34, mass: 0.7 }}
      style={
        pos
          ? {
              top: pos.top,
              left: pos.left,
              transformOrigin: pos.up ? "bottom left" : "top left",
            }
          : { top: -9999, left: -9999 }
      }
      className="fixed z-50 flex w-64 flex-col rounded-lg border border-line bg-paper p-1 shadow-[0_8px_28px_-6px_rgba(15,15,15,0.18),0_0_0_1px_rgba(15,15,15,0.04)]"
    >
      <p className="px-2 pt-1 pb-1.5 text-xs text-muted">{label}</p>
      {children}
    </motion.div>,
    document.body,
  );
}

export function MenuItem({
  onSelect,
  selected = false,
  children,
  hint,
}: {
  onSelect: () => void;
  selected?: boolean;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={selected}
      onClick={onSelect}
      className="flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-hover focus:bg-hover focus:outline-none"
    >
      <span className="flex min-w-0 flex-1 flex-col py-1">
        <span className="flex">{children}</span>
        {hint && <span className="truncate text-xs text-muted">{hint}</span>}
      </span>
      {selected && <Icon name="check" className="size-4 shrink-0 text-muted" />}
    </button>
  );
}

/** Column header with a small type icon, as in a database table. */
export function Th({ icon, children, className = "" }: { icon?: IconName; children?: ReactNode; className?: string }) {
  return (
    <th scope="col" className={`h-9 border-b border-line px-2 text-left text-sm font-normal whitespace-nowrap text-muted ${className}`}>
      <span className="inline-flex items-center gap-1.5">
        {icon && <Icon name={icon} className="size-3.5 text-faint" />}
        {children}
      </span>
    </th>
  );
}

/**
 * Icons are Lucide (one stroke family, drawn on a 24px grid). Pages refer to them by role,
 * so swapping a glyph happens here only.
 */
const ICONS = {
  text: Type,
  check: Check,
  status: CircleDot,
  clock: Clock,
  calendar: CalendarDays,
  list: ListChecks,
  repeat: Repeat2,
  target: Target,
  tag: TagGlyph,
  sun: Sun,
  table: Sheet,
  grid: LayoutGrid,
  settings: SlidersHorizontal,
  plus: Plus,
  drag: GripVertical,
  user: User,
  bell: Bell,
  moon: Moon,
  download: Download,
  chevron: ChevronRight,
  pin: MapPin,
  flag: Flag,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, className = "size-4", stroke = 1.75 }: { name: IconName; className?: string; stroke?: number }) {
  const Glyph = ICONS[name];
  return <Glyph className={className} strokeWidth={stroke} aria-hidden />;
}
