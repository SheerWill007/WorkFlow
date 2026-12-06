"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import LinesEditor, { emptyLine } from "@/components/finance/LinesEditor";
import { PageError, PageLoading } from "@/components/PageState";
import { toDateInput } from "@/lib/format";
import { sendJson, useFetch } from "@/lib/use-fetch";

const inFifteenDays = () => toDateInput(new Date(Date.now() + 15 * 24 * 60 * 60 * 1000));

function NewVendorBillForm() {
  const router = useRouter();
  const presetPo = useSearchParams().get("purchaseOrderId") ?? "";
  const vendors = useFetch("/api/partners?type=VENDOR");
  const projects = useFetch("/api/projects");
  const products = useFetch("/api/products");
  const orders = useFetch("/api/purchase-orders");

  const [form, setForm] = useState({
    partnerId: "",
    projectId: "",
    purchaseOrderId: presetPo,
    number: "",
    date: toDateInput(),
    dueDate: inFifteenDays(),
  });
  const [lines, setLines] = useState([emptyLine()]);
  const [saving, setSaving] = useState(null);
  const [error, setError] = useState("");
  const [appliedPo, setAppliedPo] = useState(null);

  const loadError = vendors.error || projects.error || orders.error;
  if (loadError) return <PageError message={loadError} />;
  if (!vendors.data || !projects.data || !orders.data) return <PageLoading label="Loading" />;

  const billableOrders = orders.data.filter((po) => ["APPROVED", "CONFIRMED", "DONE"].includes(po.status));

  // Copy vendor, project and lines from a purchase order the first time it's picked.
  const applyPurchaseOrder = (poId) => {
    setForm((f) => ({ ...f, purchaseOrderId: poId }));
    const po = orders.data.find((o) => o.id === poId);
    if (!po || appliedPo === poId) return;
    setAppliedPo(poId);
    setForm((f) => ({ ...f, purchaseOrderId: poId, partnerId: po.partnerId || f.partnerId, projectId: po.projectId || f.projectId }));
    if (po.lines?.length) {
      setLines(
        po.lines.map((l) => ({
          productId: l.productId || "",
          description: l.description || l.product?.name || "",
          quantity: Number(l.quantity),
          unit: l.unit || "",
          unitPrice: Number(l.unitPrice),
          taxPercent: Number(l.taxPercent || 0),
        }))
      );
    }
  };
  if (presetPo && appliedPo === null && orders.data.some((o) => o.id === presetPo)) applyPurchaseOrder(presetPo);

  const save = async (confirm) => {
    setError("");
    if (!form.partnerId) return setError("Choose the vendor who sent this bill.");
    setSaving(confirm ? "confirm" : "draft");
    try {
      const bill = await sendJson("/api/vendor-bills", "POST", { ...form, confirm, lines });
      toast.success(`${bill.number} ${confirm ? "recorded and confirmed" : "saved as a draft"}`);
      router.push(`/dashboard/vendor-bills/${bill.id}`);
    } catch (err) {
      setError(err.message);
      setSaving(null);
    }
  };

  const field = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 pb-16 sm:px-6">
      <Button asChild variant="ghost" size="sm">
        <Link href="/dashboard/vendor-bills">
          <ArrowLeft className="mr-1 h-4 w-4" /> Vendor bills
        </Link>
      </Button>

      <div>
        <h1 className="font-display text-3xl font-medium tracking-tight">New vendor bill</h1>
        <p className="mt-1 text-muted-foreground">Record a bill a supplier sent you. Confirmed bills count towards the project&apos;s cost.</p>
      </div>

      <form
        className="of-panel space-y-6 p-6"
        onSubmit={(e) => {
          e.preventDefault();
          save(true);
        }}
      >
        <div className="grid gap-4 md:grid-cols-3">
          <div className="grid gap-1.5">
            <Label htmlFor="po">From purchase order (optional)</Label>
            <select id="po" className={field} value={form.purchaseOrderId} onChange={(e) => applyPurchaseOrder(e.target.value)}>
              <option value="">None</option>
              {billableOrders.map((po) => (
                <option key={po.id} value={po.id}>
                  {po.number}
                  {po.partner?.name ? ` · ${po.partner.name}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vendor">Vendor *</Label>
            <select id="vendor" required className={field} value={form.partnerId} onChange={(e) => setForm({ ...form, partnerId: e.target.value })}>
              <option value="">Choose a vendor</option>
              {vendors.data.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="project">Project</Label>
            <select id="project" className={field} value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
              <option value="">No project</option>
              {projects.data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code ? `${p.code} · ` : ""}
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="number">Bill number</Label>
            <Input id="number" placeholder="Automatic (BILL-2026-…)" value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="date">Bill date</Label>
            <Input id="date" type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="due">Due date</Label>
            <Input id="due" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </div>
        </div>

        <LinesEditor lines={lines} onChange={setLines} products={products.data ?? []} priceField="costPrice" />

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={Boolean(saving)} onClick={() => save(false)}>
            {saving === "draft" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save as draft
          </Button>
          <Button type="submit" disabled={Boolean(saving)}>
            {saving === "confirm" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save and confirm
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function NewVendorBillPage() {
  // useSearchParams needs a Suspense boundary for the production build.
  return (
    <Suspense fallback={<PageLoading label="Loading" />}>
      <NewVendorBillForm />
    </Suspense>
  );
}
