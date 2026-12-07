"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import StatusBadge, { Pill } from "@/components/finance/StatusBadge";
import { LogoMark } from "@/components/Logo";
import { formatDate, formatINR, isOverdue, outstanding } from "@/lib/format";

/**
 * Read-only, printable view of an invoice (kind="invoice") or vendor bill (kind="bill").
 * `actions` renders above the document and is hidden when printing.
 */
export default function DocumentView({ kind, doc, actions, canRemovePayments = false, onChanged }) {
  const [removing, setRemoving] = useState(null);
  const isInvoice = kind === "invoice";
  const paid = Number(doc.total) - outstanding(doc);
  const overdue = isOverdue(doc);

  const removePayment = async (payment) => {
    if (!confirm(`Remove the ${formatINR(payment.amount)} payment from ${doc.number}?`)) return;
    setRemoving(payment.id);
    try {
      const res = await fetch(`/api/payments/${payment.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not remove the payment");
      toast.success("Payment removed");
      onChanged?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRemoving(null);
    }
  };

  const party = doc.partner;
  const sourceOrder = isInvoice ? doc.salesOrder : doc.purchaseOrder;
  const sourceHref = sourceOrder
    ? isInvoice
      ? `/dashboard/sales-orders/${sourceOrder.id}`
      : `/dashboard/purchase-orders/${sourceOrder.id}`
    : null;

  return (
    <div className="space-y-4">
      {actions && <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div>}

      <article className="of-panel overflow-hidden print:border-0 print:bg-white print:text-black">
        <header className="flex flex-col gap-4 border-b border-border p-6 sm:flex-row sm:items-start sm:justify-between sm:p-8">
          <div>
            <p className="of-eyebrow mb-2">{isInvoice ? "Customer invoice" : "Vendor bill"}</p>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-3xl font-medium tracking-tight">{doc.number}</h1>
              <StatusBadge status={doc.status} kind={isInvoice ? "invoice" : "bill"} />
              {overdue && <Pill tone="bad">Overdue</Pill>}
            </div>
          </div>
          <div className="flex items-center gap-2 text-right">
            <LogoMark className="h-7 w-7" />
            <span className="font-display text-lg font-semibold">OneFlow</span>
          </div>
        </header>

        <section className="grid gap-6 border-b border-border p-6 sm:grid-cols-2 sm:p-8">
          <div>
            <p className="of-eyebrow mb-2">{isInvoice ? "Bill to" : "From"}</p>
            {party ? (
              <div className="space-y-0.5 text-sm">
                <p className="font-medium">{party.name}</p>
                {party.contactName && <p className="text-muted-foreground">{party.contactName}</p>}
                {party.email && <p className="text-muted-foreground">{party.email}</p>}
                {party.phone && <p className="text-muted-foreground">{party.phone}</p>}
                {party.address && <p className="text-muted-foreground">{party.address}</p>}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No partner</p>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Date</dt>
            <dd>{formatDate(doc.date)}</dd>
            <dt className="text-muted-foreground">Due</dt>
            <dd className={overdue ? "font-medium text-red-600 dark:text-red-400" : undefined}>{formatDate(doc.dueDate)}</dd>
            <dt className="text-muted-foreground">Project</dt>
            <dd>
              {doc.project ? (
                <Link href={`/dashboard/projects/${doc.project.id}`} className="text-brand hover:underline">
                  {doc.project.code ? `${doc.project.code} · ` : ""}
                  {doc.project.name}
                </Link>
              ) : (
                "—"
              )}
            </dd>
            <dt className="text-muted-foreground">{isInvoice ? "Sales order" : "Purchase order"}</dt>
            <dd>
              {sourceOrder ? (
                <Link href={sourceHref} className="text-brand hover:underline">
                  {sourceOrder.number}
                </Link>
              ) : (
                "—"
              )}
            </dd>
          </dl>
        </section>

        <section className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground print:bg-transparent">
              <tr>
                <th className="px-6 py-2 font-medium sm:px-8">Item</th>
                <th className="px-3 py-2 text-right font-medium">Qty × price</th>
                <th className="px-3 py-2 text-right font-medium">Tax</th>
                <th className="px-6 py-2 text-right font-medium sm:px-8">Amount</th>
              </tr>
            </thead>
            <tbody>
              {doc.lines.map((line) => (
                <tr key={line.id} className="border-t border-border">
                  <td className="px-6 py-3 sm:px-8">
                    <p>{line.description || line.product?.name || "Item"}</p>
                    {line.product?.sku && <p className="text-xs text-muted-foreground">{line.product.sku}</p>}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {Number(line.quantity)}
                    {line.unit ? ` ${line.unit}` : ""} × {formatINR(line.unitPrice)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">{Number(line.taxPercent || 0)}%</td>
                  <td className="px-6 py-3 text-right font-mono tabular-nums sm:px-8">{formatINR(line.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="flex justify-end border-t border-border p-6 sm:p-8">
          <dl className="w-full max-w-xs space-y-1.5 text-sm">
            <Row label="Subtotal" value={formatINR(doc.subtotal)} />
            <Row label="Tax" value={formatINR(doc.taxTotal)} />
            <Row label="Total" value={formatINR(doc.total)} strong />
            <Row label={isInvoice ? "Received" : "Paid"} value={formatINR(paid)} />
            <Row label="Outstanding" value={formatINR(outstanding(doc))} strong accent={outstanding(doc) > 0} />
          </dl>
        </section>

        {doc.payments.length > 0 && (
          <section className="border-t border-border p-6 sm:p-8">
            <p className="of-eyebrow mb-3">Payments</p>
            <ul className="divide-y divide-border rounded-xl border border-border">
              {doc.payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <div>
                    <p className="font-mono tabular-nums">{formatINR(p.amount)}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(p.date)}
                      {p.method ? ` · ${p.method}` : ""}
                      {p.reference ? ` · ${p.reference}` : ""}
                    </p>
                  </div>
                  {canRemovePayments && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="print:hidden"
                      aria-label={`Remove payment of ${formatINR(p.amount)}`}
                      disabled={removing === p.id}
                      onClick={() => removePayment(p)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </article>
    </div>
  );
}

function Row({ label, value, strong, accent }) {
  return (
    <div className={`flex justify-between ${strong ? "border-t border-border pt-1.5 font-semibold" : "text-muted-foreground"}`}>
      <dt>{label}</dt>
      <dd className={`font-mono tabular-nums ${accent ? "text-brand" : ""}`}>{value}</dd>
    </div>
  );
}
