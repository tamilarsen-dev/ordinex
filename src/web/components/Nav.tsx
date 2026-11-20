import { motion } from "motion/react";
import { NavLink } from "react-router";
import { Icon, type IconName } from "./ui";

const PAGES: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "Today", icon: "sun" },
  { to: "/log", label: "Log", icon: "table" },
  { to: "/routines", label: "Routines", icon: "list" },
  { to: "/plan", label: "Plan", icon: "calendar" },
  { to: "/settings", label: "Settings", icon: "settings" },
];

/** The highlight slides from the old page to the new one, so the move reads as one step. */
const SLIDE = {
  type: "spring",
  stiffness: 520,
  damping: 40,
  mass: 0.8,
} as const;

/** Page list: a sidebar on wide screens, a bottom bar on phones. */
export function Nav({ name }: { name: string }) {
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col gap-1 border-r border-line bg-side px-2 py-3 md:flex">
        <div className="mb-3 flex min-h-9 items-center gap-2 px-2">
          <span className="flex size-6 items-center justify-center rounded-[5px] bg-ink text-xs font-bold text-paper" aria-hidden>
            {(name || "O").slice(0, 1).toUpperCase()}
          </span>
          <span className="truncate text-sm font-semibold">{name ? `${name}'s ORDINEX` : "ORDINEX"}</span>
        </div>
        <nav aria-label="Pages">
          <ul className="flex flex-col gap-px">
            {PAGES.map((p) => (
              <li key={p.to}>
                <NavLink
                  to={p.to}
                  end={p.to === "/"}
                  className={({ isActive }) =>
                    `relative flex min-h-8 items-center gap-2.5 rounded-md px-2 text-sm transition-colors ${
                      isActive ? "font-medium text-ink" : "text-muted hover:bg-hover/70 hover:text-ink"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span layoutId="nav-side" transition={SLIDE} className="absolute inset-0 rounded-md bg-hover" aria-hidden />
                      )}
                      <Icon name={p.icon} className="relative size-[1.125rem]" />
                      <span className="relative">{p.label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <nav
        aria-label="Pages"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <ul className="grid grid-cols-5">
          {PAGES.map((p) => (
            <li key={p.to}>
              <NavLink
                to={p.to}
                end={p.to === "/"}
                className={({ isActive }) =>
                  `relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.6875rem] transition-colors ${
                    isActive ? "font-semibold text-ink" : "text-muted"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="nav-bottom"
                        transition={SLIDE}
                        className="absolute top-0 h-0.5 w-8 rounded-full bg-ink"
                        aria-hidden
                      />
                    )}
                    <motion.span animate={{ y: isActive ? -1 : 0 }} transition={SLIDE} className="flex">
                      <Icon name={p.icon} className="size-5" stroke={isActive ? 2.1 : 1.75} />
                    </motion.span>
                    {p.label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
