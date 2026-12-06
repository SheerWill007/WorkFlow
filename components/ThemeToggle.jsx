"use client";

import { Sun, Moon } from "lucide-react";

const STORAGE_KEY = "theme";

/**
 * Square icon button that flips between dark (default) and light.
 * The icon is picked by CSS from the `dark` class, so there is no state
 * to keep in sync and nothing flickers on first paint.
 */
export default function ThemeToggle({ className = "" }) {
  const toggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {}
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle light and dark theme"
      className={`inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-border text-muted-foreground transition-colors hover:border-[var(--line-hi)] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)] ${className}`}
    >
      <Sun className="hidden h-4 w-4 dark:block" />
      <Moon className="h-4 w-4 dark:hidden" />
    </button>
  );
}
