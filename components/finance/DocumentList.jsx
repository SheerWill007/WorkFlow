"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FileText, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import StatusBadge, { Pill } from "@/components/finance/StatusBadge";
import { formatDate, formatINR, isOverdue, outstanding } from "@/lib/format";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "draft", label: "Drafts" },
  { key: "open", label: "Unpaid" },
  { key: "overdue", label: "Overdue" },
  { key: "paid", label: "Paid" },
];

const OPEN = ["SENT", "CONFIRMED", "PARTIAL"];

function matches(doc, filter) {
  switch (filter) {
    case "draft":
      return doc.status === "DRAFT";
    case "open":
      return OPEN.includes(doc.status);
    case "overdue":
      return isOverdue(doc);
    case "paid":
      return doc.status === "PAID";
    default:
      return true;
  }
}

/**
 * List of invoices (kind="invoice") or vendor bills (kind="bill") with
 * money-at-a-glance cards and filters.
 */
export default function DocumentList({ kind, docs, title, description, newHref, canCreate }) {
  const [filter, setFilter] = useState("all");
  const isInvoice = kind === "invoice";
  const basePath = isInvoice ? "/dashboard/invoices" : "/dashboard/vendor-bills";

  const summary = useMemo(() => {
    const open = docs.filter((d) => OPEN.includes(d.status));
    const overdue = docs.filter(isOverdue);
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const paidThisMonth = docs
      .flatMap((d) => d.payments ?? [])
      .filter((p) => new Date(p.date) >= monthStart)
      .reduce((s, p) => s + Number(p.amount), 0);
    return {
      outstanding: open.reduce((s, d) => s + outstanding(d), 0),
      openCount: open.length,
      overdue: overdue.reduce((s, d) => s + outstanding(d), 0),
      overdueCount: overdue.length,
      paidThisMonth,
      drafts: docs.filter((d) => d.status === "DRAFT").length,
    };
  }, [docs]);

  const visible = docs.filter((d) => matches(d, filter));

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 pb-16 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="of-display text-4xl">{title}</h1>
          <p className="mt-1 text-muted-foreground">{description}</p>
        </div>
        {canCreate && (
          <Button asChild>
            <Link href={newHref}>
              <Plus className="mr-1 h-4 w-4" /> {isInvoice ? "New invoice" : "New vendor bill"}
            </Link>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={isInvoice ? "Owed to us" : "We owe"} value={formatINR(summary.outstanding)} hint={`${summary.openCount} unpaid`} />
        <Stat label="Overdue" value={formatINR(summary.overdue)} hint={`${summary.overdueCount} past due`} tone={summary.overdueCount ? "bad" : undefined} />
        <Stat label={isInvoice ? "Received this month" : "Paid this month"} value={formatINR(summary.paidThisMonth)} />
        <Stat label="Drafts" value={summary.drafts} hint="not sent yet" />
      </div>

      <div role="tablist" aria-label="Filter" className="flex w-fit max-w-full divide-x divide-border overflow-x-auto border border-border [scrollbar-width:none]">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            role="tab"
            aria-selected={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`shrink-0 px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.04em] transition-colors ${
              filter === f.key ? "bg-foreground text-background" : "hover:bg-accent"
            }`}
          >
            {f.label}
            <span className="ml-1.5 opacity-60">{docs.filter((d) => matches(d, f.key)).length}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="of-panel flex flex-col items-center justify-center gap-3 py-16 text-center">
          <FileText className="h-10 w-10 text-muted-foreground" />
          <p className="font-medium">Nothing here</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            {filter === "all"
              ? isInvoice
                ? "Create an invoice, or invoice a confirmed sales order in one click."
                : "Record a bill when a vendor sends one, or bill a purchase order."
              : "No documents match this filter."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="text-left font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-3 font-medium">Number</th>
                <th className="px-4 py-3 font-medium">{isInvoice ? "Customer" : "Vendor"}</th>
                <th className="px-4 py-3 font-medium">Project</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Due</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Total</th>
                <th className="px-4 py-3 text-right font-medium">Outstanding</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((doc) => (
                <tr key={doc.id} className="border-b border-border last:border-0 hover:bg-accent/40">
                  <td className="whitespace-nowrap px-4 py-3">
                    <Link href={`${basePath}/${doc.id}`} className="font-medium text-foreground hover:text-brand hover:underline">
                      {doc.number}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{doc.partner?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{doc.project ? doc.project.code || doc.project.name : "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(doc.date)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(doc.dueDate)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <StatusBadge status={doc.status} kind={kind} />
                      {isOverdue(doc) && <Pill tone="bad">Overdue</Pill>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(doc.total)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {doc.status === "CANCELLED" || doc.status === "DRAFT" ? "—" : formatINR(outstanding(doc))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, hint, tone }) {
  return (
    <div className="of-panel p-4">
      <p className="of-label">{label}</p>
      <p className={`mt-5 text-[19px] font-bold leading-none tracking-[-0.035em] tabular-nums sm:text-2xl xl:text-3xl ${tone === "bad" ? "text-red-600 dark:text-red-400" : ""}`}>{value}</p>
      {hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
