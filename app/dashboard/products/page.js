"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Loader2, Package, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageError, PageLoading } from "@/components/PageState";
import { formatINR } from "@/lib/format";
import { hasPermission } from "@/lib/permissions.mjs";
import { sendJson, useFetch } from "@/lib/use-fetch";

const EMPTY = { name: "", sku: "", unit: "", salesPrice: "", costPrice: "", taxPercent: "18", description: "" };

function margin(p) {
  const sale = Number(p.salesPrice);
  const cost = Number(p.costPrice);
  if (!sale || p.costPrice === null || p.costPrice === undefined) return null;
  return Math.round(((sale - cost) / sale) * 100);
}

export default function ProductsPage() {
  const { data: session } = useSession();
  const role = session?.user?.role;
  const { data, error, loading, reload } = useFetch("/api/products");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null);

  if (error) return <PageError message={error} />;
  if (loading || !data) return <PageLoading label="Loading products" />;

  const canCreate = hasPermission(role, "products", "create");
  const canUpdate = hasPermission(role, "products", "update");
  const canDelete = hasPermission(role, "products", "delete");
  const q = query.trim().toLowerCase();
  const visible = data.filter((p) => !q || p.name.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q));

  const remove = async (product) => {
    if (!confirm(`Delete ${product.name}? Existing orders and invoices keep their lines.`)) return;
    try {
      await sendJson(`/api/products/${product.id}`, "DELETE");
      toast.success(`${product.name} deleted`);
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 pb-16 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight">Products & services</h1>
          <p className="mt-1 text-muted-foreground">Prices and tax rates that fill in order and invoice lines.</p>
        </div>
        <div className="flex gap-2">
          <div className="relative sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Search products" placeholder="Search name or SKU" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {canCreate && (
            <Button onClick={() => setEditing(EMPTY)}>
              <Plus className="mr-1 h-4 w-4" /> Add
            </Button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="of-panel flex flex-col items-center gap-3 py-16 text-center">
          <Package className="h-10 w-10 text-muted-foreground" />
          <p className="font-medium">{data.length === 0 ? "No products yet" : "No matches"}</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">SKU</th>
                <th className="px-4 py-3 font-medium">Unit</th>
                <th className="px-4 py-3 text-right font-medium">Sale price</th>
                <th className="px-4 py-3 text-right font-medium">Cost</th>
                <th className="px-4 py-3 text-right font-medium">Margin</th>
                <th className="px-4 py-3 text-right font-medium">Tax</th>
                <th className="w-24 px-4 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <p className="font-medium">{p.name}</p>
                    {p.description && <p className="text-xs text-muted-foreground">{p.description}</p>}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{p.sku || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{p.unit || "—"}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{p.salesPrice !== null ? formatINR(p.salesPrice) : "—"}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-muted-foreground">{p.costPrice !== null ? formatINR(p.costPrice) : "—"}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{margin(p) !== null ? `${margin(p)}%` : "—"}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{p.taxPercent !== null ? `${Number(p.taxPercent)}%` : "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {canUpdate && (
                        <Button variant="ghost" size="icon" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button variant="ghost" size="icon" aria-label={`Delete ${p.name}`} onClick={() => remove(p)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <ProductDialog
          product={editing}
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

function ProductDialog({ product, onClose, onSaved }) {
  const isNew = !product.id;
  const [form, setForm] = useState({ ...EMPTY, ...Object.fromEntries(Object.entries(product).map(([k, v]) => [k, v ?? ""])) });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const { name, sku, unit, salesPrice, costPrice, taxPercent, description } = form;
      const saved = await sendJson(isNew ? "/api/products" : `/api/products/${product.id}`, isNew ? "POST" : "PATCH", {
        name,
        sku,
        unit,
        salesPrice,
        costPrice,
        taxPercent,
        description,
      });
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
            <DialogTitle>{isNew ? "Add product or service" : `Edit ${product.name}`}</DialogTitle>
            <DialogDescription>Sale price fills invoices; cost fills purchase orders and bills.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4 sm:grid-cols-3">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="pr-name">Name *</Label>
              <Input id="pr-name" required minLength={2} value={form.name} onChange={set("name")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pr-sku">SKU</Label>
              <Input id="pr-sku" value={form.sku} onChange={set("sku")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pr-sale">Sale price (₹)</Label>
              <Input id="pr-sale" type="number" min="0" step="0.01" value={form.salesPrice} onChange={set("salesPrice")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pr-cost">Cost (₹)</Label>
              <Input id="pr-cost" type="number" min="0" step="0.01" value={form.costPrice} onChange={set("costPrice")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pr-tax">Tax %</Label>
              <Input id="pr-tax" type="number" min="0" max="100" step="0.01" value={form.taxPercent} onChange={set("taxPercent")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pr-unit">Unit</Label>
              <Input id="pr-unit" placeholder="hour, day, item" value={form.unit} onChange={set("unit")} />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="pr-desc">Description</Label>
              <Textarea id="pr-desc" rows={2} value={form.description} onChange={set("description")} />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive sm:col-span-3">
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
              {isNew ? "Add" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
