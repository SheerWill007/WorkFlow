"use client";

import Link from "next/link";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/finance/StatusBadge";
import { PageError, PageLoading } from "@/components/PageState";
import { DashboardHeader, Kpi, Panel, chartTooltipStyle } from "@/components/dashboards/widgets";
import { formatDate, formatINR, formatINRCompact } from "@/lib/format";
import { useFetch } from "@/lib/use-fetch";

export default function FinanceDashboard({ user }) {
  const { data, error, loading } = useFetch("/api/dashboard/finance");

  if (error) return <PageError message={error} />;
  if (loading || !data) return <PageLoading label="Loading finance overview" />;

  const { receivables, payables, cashflow, approvals, upcoming, projects } = data;
  const net = receivables.outstanding - payables.outstanding;

  return (
    <div className="space-y-6">
      <DashboardHeader
        eyebrow="Finance"
        title={`Hello, ${user?.name?.split(" ")[0] ?? "there"}`}
        subtitle="Money owed in and out, and what needs a decision."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/dashboard/vendor-bills/new">
                <Plus className="mr-1 h-4 w-4" /> Vendor bill
              </Link>
            </Button>
            <Button asChild>
              <Link href="/dashboard/invoices/new">
                <Plus className="mr-1 h-4 w-4" /> Invoice
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Customers owe us" value={formatINR(receivables.outstanding)} hint={`${receivables.count} open invoices`} href="/dashboard/invoices" />
        <Kpi
          label="Overdue from customers"
          value={formatINR(receivables.overdue)}
          hint={`${receivables.overdueCount} past due`}
          tone={receivables.overdueCount ? "bad" : undefined}
          href="/dashboard/invoices"
        />
        <Kpi label="We owe vendors" value={formatINR(payables.outstanding)} hint={`${payables.count} open bills`} href="/dashboard/vendor-bills" />
        <Kpi
          label="Net position"
          value={formatINR(net)}
          hint="owed to us minus owed by us"
          tone={net >= 0 ? "good" : "bad"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="Cash in and out" description="Payments recorded per month, last 6 months">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashflow} margin={{ left: 0, right: 8, top: 4 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickFormatter={formatINRCompact} />
                <Tooltip {...chartTooltipStyle} formatter={(v) => formatINR(v)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="in" name="Received" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="out" name="Paid out" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Waiting on a decision">
          <ul className="space-y-3 text-sm">
            <li className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
              <div>
                <p className="font-medium">Purchase orders to approve</p>
                <p className="text-xs text-muted-foreground">{formatINR(approvals.purchaseOrders.total)}</p>
              </div>
              <Button asChild size="sm" variant={approvals.purchaseOrders.count ? "default" : "outline"}>
                <Link href="/dashboard/purchase-orders">{approvals.purchaseOrders.count}</Link>
              </Button>
            </li>
            <li className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
              <div>
                <p className="font-medium">Expenses to approve</p>
                <p className="text-xs text-muted-foreground">{formatINR(approvals.expenses.total)}</p>
              </div>
              <Button asChild size="sm" variant={approvals.expenses.count ? "default" : "outline"}>
                <Link href="/dashboard/expenses">{approvals.expenses.count}</Link>
              </Button>
            </li>
          </ul>

          <h3 className="mb-2 mt-5 text-sm font-medium">Due in the next two weeks</h3>
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing due soon.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {upcoming.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 py-2">
                  <Link href={d.kind === "invoice" ? `/dashboard/invoices/${d.id}` : `/dashboard/vendor-bills/${d.id}`} className="min-w-0 hover:underline">
                    <span className="font-medium">{d.number}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {d.kind === "invoice" ? "from" : "to"} {d.partner ?? "—"} · {formatDate(d.dueDate)}
                    </span>
                  </Link>
                  <div className="flex shrink-0 items-center gap-2">
                    {d.overdue && <Pill tone="bad">Overdue</Pill>}
                    <span className={`font-mono tabular-nums ${d.kind === "invoice" ? "text-green-600 dark:text-green-400" : ""}`}>
                      {d.kind === "invoice" ? "+" : "−"}
                      {formatINRCompact(d.owed)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Profit by project" description="Revenue from confirmed sales orders; cost from purchases, bills, expenses and hours">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr className="border-b border-border">
                <th className="py-2 pr-3 font-medium">Project</th>
                <th className="px-3 py-2 text-right font-medium">Revenue</th>
                <th className="px-3 py-2 text-right font-medium">Cost</th>
                <th className="px-3 py-2 text-right font-medium">Profit</th>
                <th className="py-2 pl-3 text-right font-medium">Margin</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0">
                  <td className="py-2.5 pr-3">
                    <Link href={`/dashboard/projects/${p.id}`} className="hover:underline">
                      {p.code ? <span className="mr-1.5 font-mono text-xs text-muted-foreground">{p.code}</span> : null}
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatINR(p.revenue)}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted-foreground">{formatINR(p.cost)}</td>
                  <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${p.profit < 0 ? "text-red-600 dark:text-red-400" : ""}`}>{formatINR(p.profit)}</td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums">{p.margin === null ? "—" : `${p.margin}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
