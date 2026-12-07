"use client";

import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import StatusBadge from "@/components/finance/StatusBadge";
import { PageError, PageLoading } from "@/components/PageState";
import { DashboardHeader, Kpi, Panel, chartTooltipStyle } from "@/components/dashboards/widgets";
import { formatDate, formatINR, formatINRCompact } from "@/lib/format";
import { useFetch } from "@/lib/use-fetch";

export default function SalesDashboard({ user }) {
  const { data, error, loading } = useFetch("/api/dashboard/sales");

  if (error) return <PageError message={error} />;
  if (loading || !data) return <PageLoading label="Loading sales overview" />;

  const { pipeline, waiting, monthly, billing, topCustomers, recent } = data;
  const by = Object.fromEntries(pipeline.map((p) => [p.status, p]));
  const open = ["DRAFT", "PENDING_APPROVAL", "APPROVED"].reduce((s, k) => s + by[k].total, 0);
  const openCount = ["DRAFT", "PENDING_APPROVAL", "APPROVED"].reduce((s, k) => s + by[k].count, 0);
  const collectedPct = billing.invoiced > 0 ? Math.round((billing.collected / billing.invoiced) * 100) : 0;

  return (
    <div className="space-y-6">
      <DashboardHeader
        eyebrow="Sales"
        title={`Hello, ${user?.name?.split(" ")[0] ?? "there"}`}
        subtitle="Your pipeline, approvals and what customers still owe."
        actions={
          <Button asChild>
            <Link href="/dashboard/sales-orders">
              <Plus className="mr-1 h-4 w-4" /> Sales order
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Open pipeline" value={formatINR(open)} hint={`${openCount} orders not yet confirmed`} href="/dashboard/sales-orders" />
        <Kpi label="Confirmed revenue" value={formatINR(by.CONFIRMED.total)} hint={`${by.CONFIRMED.count} confirmed orders`} tone="good" />
        <Kpi label="Invoiced" value={formatINR(billing.invoiced)} hint={`${collectedPct}% collected`} href="/dashboard/invoices" />
        <Kpi label="Still to collect" value={formatINR(billing.outstanding)} tone={billing.outstanding > 0 ? "bad" : undefined} href="/dashboard/invoices" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="Confirmed revenue" description="By month, last 6 months">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ left: 0, right: 8, top: 4 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickFormatter={formatINRCompact} />
                <Tooltip {...chartTooltipStyle} formatter={(v) => formatINR(v)} />
                <Bar dataKey="revenue" name="Revenue" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Pipeline">
          <ul className="space-y-2.5">
            {pipeline.map((p) => {
              const max = Math.max(...pipeline.map((x) => x.total), 1);
              return (
                <li key={p.status}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <StatusBadge status={p.status} kind="order" />
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      {p.count} · {formatINRCompact(p.total)}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-accent">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${(p.total / max) * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Waiting for approval" className="lg:col-span-2">
          {waiting.length === 0 ? (
            <p className="text-sm text-muted-foreground">No orders are waiting.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {waiting.map((so) => (
                <li key={so.id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link href={`/dashboard/sales-orders/${so.id}`} className="min-w-0 hover:underline">
                    <span className="font-medium">{so.number}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {so.partner?.name ?? "—"} · {so.project?.name ?? "no project"} · sent {formatDate(so.requestedAt)}
                    </span>
                  </Link>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusBadge status={so.status} kind="order" />
                    <span className="font-mono tabular-nums">{formatINRCompact(so.total)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Top customers">
          {topCustomers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No confirmed orders yet.</p>
          ) : (
            <ol className="space-y-2 text-sm">
              {topCustomers.map((c, i) => (
                <li key={c.name} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">
                    <span className="mr-2 font-mono text-xs text-muted-foreground">{i + 1}</span>
                    {c.name}
                  </span>
                  <span className="font-mono tabular-nums">{formatINRCompact(c.revenue)}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>

      <Panel title="Latest orders">
        <ul className="divide-y divide-border text-sm">
          {recent.map((so) => (
            <li key={so.id} className="flex items-center justify-between gap-3 py-2.5">
              <Link href={`/dashboard/sales-orders/${so.id}`} className="min-w-0 hover:underline">
                <span className="font-medium">{so.number}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {so.partner?.name ?? "—"} · {formatDate(so.date)}
                </span>
              </Link>
              <div className="flex shrink-0 items-center gap-2">
                <StatusBadge status={so.status} kind="order" />
                <span className="font-mono tabular-nums">{formatINRCompact(so.total)}</span>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
