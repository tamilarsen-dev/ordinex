import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "danger" };

export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  const look = {
    primary: "bg-act text-act-ink font-semibold active:brightness-95",
    quiet: "border border-line text-ink active:bg-line/40",
    danger: "border border-line text-red-700 dark:text-red-300 active:bg-line/40",
  }[variant];
  return (
    <button
      type="button"
      className={`min-h-12 rounded-2xl px-5 text-sm transition disabled:opacity-40 ${look} ${className}`}
      {...props}
    />
  );
}

export function Screen({ title, children, action }: { title?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-28">
      {(title || action) && (
        <header className="flex items-center justify-between gap-4">
          {/* A text title is the page heading; anything else (e.g. "Step 2 of 6") is a label above the step's own h1. */}
          {typeof title === "string" ? <h1 className="text-lg font-bold tracking-tight">{title}</h1> : title && <div>{title}</div>}
          {action}
        </header>
      )}
      {children}
    </main>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const { className = "", ...rest } = props;
  return (
    <input
      {...rest}
      className={`min-h-12 rounded-xl border border-line bg-surface px-3.5 text-base text-ink placeholder:text-muted/70 ${className}`}
    />
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-muted">{title}</h2>
      {children}
    </section>
  );
}

export function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="text-sm text-red-700 dark:text-red-300">
      {text}
    </p>
  );
}

export function Loading() {
  return (
    <div
      className="mx-auto mt-24 size-6 animate-spin rounded-full border-2 border-line border-t-act"
      role="status"
      aria-label="Loading"
    />
  );
}

/** Toggle chip used for sessions, days and topics. */
export function Chip({
  selected,
  onClick,
  children,
  color,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  color?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      style={selected && color ? { backgroundColor: color, borderColor: color, color: "#fff" } : undefined}
      className={`min-h-11 rounded-full border px-4 text-sm transition ${
        selected ? "border-act bg-act font-semibold text-act-ink" : "border-line text-ink"
      }`}
    >
      {children}
    </button>
  );
}
