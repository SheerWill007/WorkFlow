"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Pill } from "@/components/finance/StatusBadge";
import { PageError, PageLoading } from "@/components/PageState";
import { hasPermission } from "@/lib/permissions.mjs";
import { sendJson, useFetch } from "@/lib/use-fetch";

const TABS = [
  { key: "all", label: "All" },
  { key: "CUSTOMER", label: "Customers" },
  { key: "VENDOR", label: "Vendors" },
];
const TYPE_LABEL = { CUSTOMER: "Customer", VENDOR: "Vendor", BOTH: "Customer & vendor" };
const TYPE_TONE = { CUSTOMER: "info", VENDOR: "warn", BOTH: "good" };
const EMPTY = { name: "", type: "CUSTOMER", contactName: "", email: "", phone: "", address: "" };

export default function PartnersPage() {
  const { data: session } = useSession();
  const role = session?.user?.role;
  const { data, error, loading, reload } = useFetch("/api/partners");
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null); // partner object, or EMPTY for new

  if (error) return <PageError message={error} />;
  if (loading || !data) return <PageLoading label="Loading partners" />;

  const canCreate = hasPermission(role, "partners", "create");
  const canUpdate = hasPermission(role, "partners", "update");
  const canDelete = hasPermission(role, "partners", "delete");

  const q = query.trim().toLowerCase();
  const visible = data.filter((p) => {
    if (tab !== "all" && p.type !== tab && p.type !== "BOTH") return false;
    if (!q) return true;
    return [p.name, p.contactName, p.email, p.phone].some((v) => v?.toLowerCase().includes(q));
  });

  const remove = async (partner) => {
    if (!confirm(`Delete ${partner.name}?`)) return;
    try {
      await sendJson(`/api/partners/${partner.id}`, "DELETE");
      toast.success(`${partner.name} deleted`);
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 pb-16 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight">Customers & vendors</h1>
          <p className="mt-1 text-muted-foreground">Everyone you sell to or buy from.</p>
        </div>
        {canCreate && (
          <Button onClick={() => setEditing(EMPTY)}>
            <Plus className="mr-1 h-4 w-4" /> Add partner
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Partner type" className="flex gap-1 rounded-xl border border-border p-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === t.key ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search partners" placeholder="Search name, contact, email" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="of-panel flex flex-col items-center gap-3 py-16 text-center">
          <Users className="h-10 w-10 text-muted-foreground" />
          <p className="font-medium">{data.length === 0 ? "No partners yet" : "No matches"}</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 text-right font-medium">Documents</th>
                <th className="w-24 px-4 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const docs = Object.values(p._count ?? {}).reduce((a, b) => a + b, 0);
                return (
                  <tr key={p.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-medium">{p.name}</p>
                      {p.contactName && <p className="text-xs text-muted-foreground">{p.contactName}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <Pill tone={TYPE_TONE[p.type]}>{TYPE_LABEL[p.type]}</Pill>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{p.email || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{p.phone || "—"}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{docs}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {canUpdate && (
                          <Button variant="ghost" size="icon" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${p.name}`}
                            disabled={docs > 0}
                            title={docs > 0 ? "Has linked documents" : undefined}
                            onClick={() => remove(p)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <PartnerDialog
          partner={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

function PartnerDialog({ partner, onClose, onSaved }) {
  const isNew = !partner.id;
  const [form, setForm] = useState({ ...EMPTY, ...Object.fromEntries(Object.entries(partner).map(([k, v]) => [k, v ?? ""])) });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const body = { name: form.name, type: form.type, contactName: form.contactName, email: form.email, phone: form.phone, address: form.address };
      const saved = await sendJson(isNew ? "/api/partners" : `/api/partners/${partner.id}`, isNew ? "POST" : "PATCH", body);
      toast.success(`${saved.name} ${isNew ? "added" : "saved"}`);
      onSaved();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{isNew ? "Add partner" : `Edit ${partner.name}`}</DialogTitle>
            <DialogDescription>Customers appear on sales orders and invoices; vendors on purchase orders and bills.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="p-name">Name *</Label>
              <Input id="p-name" required minLength={2} value={form.name} onChange={set("name")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="p-type">Type</Label>
              <select id="p-type" value={form.type} onChange={set("type")} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                <option value="CUSTOMER">Customer</option>
                <option value="VENDOR">Vendor</option>
                <option value="BOTH">Customer & vendor</option>
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="p-contact">Contact person</Label>
              <Input id="p-contact" value={form.contactName} onChange={set("contactName")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="p-email">Email</Label>
              <Input id="p-email" type="email" value={form.email} onChange={set("email")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="p-phone">Phone</Label>
              <Input id="p-phone" type="tel" value={form.phone} onChange={set("phone")} />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="p-address">Address</Label>
              <Textarea id="p-address" rows={2} value={form.address} onChange={set("address")} />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive sm:col-span-2">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isNew ? "Add partner" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
