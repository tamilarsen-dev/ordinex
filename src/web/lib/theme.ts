export type Theme = "system" | "light" | "dark";

export function shouldUseDark(theme: Theme, systemPrefersDark: boolean): boolean {
  return theme === "dark" || (theme === "system" && systemPrefersDark);
}

/** Sets `.dark` on <html> and the browser's theme colour. */
export function applyTheme(theme: Theme) {
  const dark = shouldUseDark(theme, window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0E1412" : "#F7FAF8");
}
