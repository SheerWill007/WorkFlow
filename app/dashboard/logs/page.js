"use client";

import { useEffect, useState } from "react";
import { Loader2, ScrollText, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pill } from "@/components/finance/StatusBadge";
import { PageError, PageLoading } from "@/components/PageState";
import { formatDateTime } from "@/lib/format";
import { useFetch } from "@/lib/use-fetch";

const ACTION_TONE = {
  CREATE: "good",
  APPROVE: "good",
  PAYMENT: "good",
  UPDATE: "info",
  STATUS: "info",
  REJECT: "warn",
  DELETE: "bad",
};

const ENTITY_LABEL = {
  CustomerInvoice: "Invoice",
  VendorBill: "Vendor bill",
  SalesOrder: "Sales order",
  PurchaseOrder: "Purchase order",
};

function useDebounced(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export default function AuditLogPage() {
  const [entity, setEntity] = useState("");
  const [action, setAction] = useState("");
  const [query, setQuery] = useState("");
  const q = useDebounced(query, 300);
  const [extra, setExtra] = useState({ key: "", logs: [], cursor: null });
  const [loadingMore, setLoadingMore] = useState(false);

  const params = new URLSearchParams();
  if (entity) params.set("entity", entity);
  if (action) params.set("action", action);
  if (q) params.set("q", q);
  const key = params.toString();
  const { data, error, loading } = useFetch(`/api/logs${key ? `?${key}` : ""}`);

  if (error) return <PageError message={error} />;
  if (loading || !data) return <PageLoading label="Loading audit log" />;

  // Rows loaded with "Load more" belong to the current filters only.
  const more = extra.key === key ? extra : { logs: [], cursor: null };
  const logs = [...data.logs, ...more.logs];
  const nextCursor = more.logs.length ? more.cursor : data.nextCursor;

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const p = new URLSearchParams(params);
      p.set("cursor", nextCursor);
      const res = await fetch(`/api/logs?${p}`);
      const page = await res.json();
      if (!res.ok) throw new Error(page.error);
      setExtra({ key, logs: [...more.logs, ...page.logs], cursor: page.nextCursor });
    } finally {
      setLoadingMore(false);
    }
  };

  const select = "h-9 rounded-md border border-input bg-background px-2 text-sm";

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 pb-16 sm:px-6">
      <div>
        <h1 className="font-display text-3xl font-medium tracking-tight">Audit log</h1>
        <p className="mt-1 text-muted-foreground">Every change people make in OneFlow, newest first.</p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search the audit log" placeholder="Search, e.g. INV-2026 or expense" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select aria-label="Filter by record type" className={select} value={entity} onChange={(e) => setEntity(e.target.value)}>
          <option value="">All records</option>
          {data.entities.map((e) => (
            <option key={e} value={e}>
              {ENTITY_LABEL[e] ?? e}
            </option>
          ))}
        </select>
        <select aria-label="Filter by action" className={select} value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">All actions</option>
          {data.actions.map((a) => (
            <option key={a} value={a}>
              {a.toLowerCase()}
            </option>
          ))}
        </select>
      </div>

      {logs.length === 0 ? (
        <div className="of-panel flex flex-col items-center gap-3 py-16 text-center">
          <ScrollText className="h-10 w-10 text-muted-foreground" />
          <p className="font-medium">Nothing recorded yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">Changes appear here as people create, edit, approve and pay things.</p>
        </div>
      ) : (
        <ol className="of-panel divide-y divide-border">
          {logs.map((log) => (
            <li key={log.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
              <div className="flex shrink-0 items-center gap-2 sm:w-44">
                <Pill tone={ACTION_TONE[log.action] ?? "neutral"}>{log.action.toLowerCase()}</Pill>
                <span className="text-xs text-muted-foreground">{ENTITY_LABEL[log.entity] ?? log.entity}</span>
              </div>
              <p className="min-w-0 flex-1 text-sm">{log.summary}</p>
              <div className="shrink-0 text-xs text-muted-foreground sm:text-right">
                <p>{log.user?.name ?? log.user?.email ?? "System"}</p>
                <p>{formatDateTime(log.createdAt)}</p>
              </div>
            </li>
          ))}
        </ol>
      )}

      {nextCursor && (
        <div className="flex justify-center">
          <Button variant="outline" disabled={loadingMore} onClick={loadMore}>
            {loadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}
