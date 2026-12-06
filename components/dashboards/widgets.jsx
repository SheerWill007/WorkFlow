import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

/** Headline number card. */
export function Kpi({ label, value, hint, tone, href }) {
  const body = (
    <>
      <p className="flex items-center justify-between text-xs text-muted-foreground">
        {label}
        {href && <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />}
      </p>
      <p
        className={`mt-1 font-display text-2xl font-medium tracking-tight ${
          tone === "bad" ? "text-red-600 dark:text-red-400" : tone === "good" ? "text-green-600 dark:text-green-400" : ""
        }`}
      >
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </>
  );
  return href ? (
    <Link href={href} className="of-panel group block p-4 transition-colors hover:border-[var(--line-hi)]">
      {body}
    </Link>
  ) : (
    <div className="of-panel p-4">{body}</div>
  );
}

/** Titled panel for charts and lists. */
export function Panel({ title, description, action, children, className = "" }) {
  return (
    <section className={`of-panel p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-medium">{title}</h2>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Dashboard page header. */
export function DashboardHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="of-eyebrow mb-2">{eyebrow}</p>}
        <h1 className="font-display text-3xl font-medium tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Recharts tooltip styled with theme tokens. */
export const chartTooltipStyle = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    color: "var(--popover-foreground)",
    fontSize: 12,
  },
  labelStyle: { color: "var(--muted-foreground)" },
  cursor: { fill: "var(--accent)", opacity: 0.5 },
};
