import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { STATUS, type Tone } from "../lib/status";
import type { CheckinValue } from "../lib/types";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "danger" | "ghost" };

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

export function Loading() {
  return (
    <div className="mx-auto mt-24 size-5 animate-spin rounded-full border-2 border-line border-t-muted" role="status" aria-label="Loading" />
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
    <span className={`inline-flex h-6 max-w-full items-center truncate rounded-[4px] px-1.5 text-sm leading-none whitespace-nowrap ${TONE[tone]}`}>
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

/** A checkbox cell. One tap toggles. */
export function Checkbox({
  checked,
  onChange,
  label,
  partial = false,
}: {
  checked: boolean;
  /** Gets the box, so a caller can anchor a menu to it. */
  onChange: (box: HTMLElement) => void;
  label: string;
  /** Shown as a dash: something other than full was recorded. */
  partial?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={partial ? "mixed" : checked}
      aria-label={label}
      onClick={(e) => onChange(e.currentTarget)}
      className="flex size-10 items-center justify-center rounded-md hover:bg-hover"
    >
      <span
        className={`flex size-[1.125rem] items-center justify-center rounded-[4px] border transition-colors ${
          checked ? "border-act bg-act text-act-ink" : partial ? "border-muted bg-hover text-muted" : "border-faint"
        }`}
      >
        {checked ? (
          <Icon name="check" className="size-3.5" stroke={3} />
        ) : partial ? (
          <span className="h-0.5 w-2 rounded bg-current" />
        ) : null}
      </span>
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
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!anchor || !ref.current) return;
    const a = anchor.getBoundingClientRect();
    const m = ref.current.getBoundingClientRect();
    const below = a.bottom + 4;
    const top = below + m.height > window.innerHeight - 8 ? Math.max(8, a.top - m.height - 4) : below;
    const left = Math.min(Math.max(8, a.left), window.innerWidth - m.width - 8);
    setPos({ top, left });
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
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      style={pos ? { top: pos.top, left: pos.left } : { top: -9999, left: -9999 }}
      className="fixed z-50 flex w-64 flex-col rounded-lg border border-line bg-paper p-1 shadow-[0_8px_28px_-6px_rgba(15,15,15,0.18),0_0_0_1px_rgba(15,15,15,0.04)]"
    >
      <p className="px-2 pt-1 pb-1.5 text-xs text-muted">{label}</p>
      {children}
    </div>,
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

export type IconName =
  | "text"
  | "check"
  | "status"
  | "clock"
  | "calendar"
  | "list"
  | "repeat"
  | "target"
  | "tag"
  | "sun"
  | "table"
  | "grid"
  | "settings"
  | "plus"
  | "drag"
  | "user"
  | "bell"
  | "moon"
  | "download"
  | "chevron"
  | "pin"
  | "flag";

const PATHS: Record<IconName, string> = {
  text: "M5 7V5h14v2M12 5v14M9 19h6",
  check: "m5 12.5 4.5 4.5L19 7.5",
  status: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  calendar: "M7 3v3M17 3v3M4 8h16M5 5h14v15H5z",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  repeat: "M4 12a8 8 0 0 1 14-5.3M20 4v4h-4M20 12a8 8 0 0 1-14 5.3M4 20v-4h4",
  target: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 11.5v1",
  tag: "M3 12V4h8l9 9-8 8-9-9zM7.5 7.5h.01",
  sun: "M12 3v2M12 19v2M5 12H3M21 12h-2M7 7 5.6 5.6M18.4 18.4 17 17M7 17l-1.4 1.4M18.4 5.6 17 7M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  table: "M4 5h16v14H4zM4 10h16M10 10v9",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  settings: "M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4",
  plus: "M12 5v14M5 12h14",
  drag: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 20a8 8 0 0 1 16 0",
  bell: "M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20h4",
  moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
  chevron: "m9 6 6 6-6 6",
  pin: "M12 21s-6-5.3-6-11a6 6 0 1 1 12 0c0 5.7-6 11-6 11zM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
  flag: "M5 21V4M5 4h11l-2 4 2 4H5",
};

export function Icon({ name, className = "size-4", stroke = 1.8 }: { name: IconName; className?: string; stroke?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "drag" ? 3.2 : stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
