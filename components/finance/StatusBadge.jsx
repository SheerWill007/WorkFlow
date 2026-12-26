import { cn } from "@/lib/utils";

const STYLES = {
  neutral: "border-border bg-muted text-muted-foreground",
  info: "border-sky-500/25 bg-sky-500/10 text-sky-600 dark:text-sky-400",
  warn: "border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  good: "border-green-500/25 bg-green-500/10 text-green-600 dark:text-green-400",
  bad: "border-red-500/25 bg-red-500/10 text-red-600 dark:text-red-400",
};

// Wording depends on the document: a confirmed bill is "To pay", a sent invoice "Sent".
const LABELS = {
  invoice: { DRAFT: "Draft", SENT: "Sent", PARTIAL: "Part paid", PAID: "Paid", CANCELLED: "Cancelled" },
  bill: { DRAFT: "Draft", CONFIRMED: "To pay", PARTIAL: "Part paid", PAID: "Paid", CANCELLED: "Cancelled" },
  order: {
    DRAFT: "Draft",
    PENDING_APPROVAL: "Awaiting approval",
    APPROVED: "Approved",
    CONFIRMED: "Confirmed",
    REJECTED: "Rejected",
    CANCELLED: "Cancelled",
    DONE: "Done",
  },
};

const TONE = {
  DRAFT: "neutral",
  PENDING_APPROVAL: "warn",
  APPROVED: "info",
  CONFIRMED: "info",
  SENT: "info",
  PARTIAL: "warn",
  PAID: "good",
  DONE: "good",
  CANCELLED: "bad",
  REJECTED: "bad",
};

export function Pill({ tone = "neutral", className, children }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.04em] whitespace-nowrap",
        STYLES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/** Status pill for invoices ("invoice"), vendor bills ("bill") and orders ("order"). */
export default function StatusBadge({ status, kind = "order", className }) {
  const label = LABELS[kind]?.[status] ?? LABELS.order[status] ?? status?.replace(/_/g, " ").toLowerCase();
  return (
    <Pill tone={TONE[status] ?? "neutral"} className={className}>
      {label}
    </Pill>
  );
}
