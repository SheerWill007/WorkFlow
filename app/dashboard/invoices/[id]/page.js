"use client";

import Link from "next/link";
import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { ArrowLeft, Ban, CreditCard, Printer, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import DocumentView from "@/components/finance/DocumentView";
import RecordPaymentDialog from "@/components/finance/RecordPaymentDialog";
import { PageError, PageLoading } from "@/components/PageState";
import { hasPermission } from "@/lib/permissions.mjs";
import { sendJson, useFetch } from "@/lib/use-fetch";

export default function InvoiceDetailPage({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const { data: session } = useSession();
  const role = session?.user?.role;
  const { data: invoice, error, loading, reload } = useFetch(`/api/invoices/${id}`);
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);

  if (error) return <PageError message={error} />;
  if (loading || !invoice) return <PageLoading label="Loading invoice" />;

  const canUpdate = hasPermission(role, "invoices", "update");
  const canPay = canUpdate && hasPermission(role, "payments", "create");
  const canDelete = hasPermission(role, "invoices", "delete");

  const act = async (action, message) => {
    setBusy(true);
    try {
      const updated = await sendJson(`/api/invoices/${id}`, "PATCH", { action });
      toast.success(updated.emailedTo ? `${message} and emailed to ${updated.emailedTo}` : message);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm(`Delete ${invoice.number}? This can't be undone.`)) return;
    setBusy(true);
    try {
      await sendJson(`/api/invoices/${id}`, "DELETE");
      toast.success(`${invoice.number} deleted`);
      router.push("/dashboard/invoices");
    } catch (err) {
      toast.error(err.message);
      setBusy(false);
    }
  };

  const status = invoice.status;
  return (
    <div className="mx-auto max-w-4xl px-4 pb-16 sm:px-6">
      <Button asChild variant="ghost" size="sm" className="mb-4 print:hidden">
        <Link href="/dashboard/invoices">
          <ArrowLeft className="mr-1 h-4 w-4" /> Invoices
        </Link>
      </Button>

      <DocumentView
        kind="invoice"
        doc={invoice}
        canRemovePayments={hasPermission(role, "payments", "delete")}
        onChanged={reload}
        actions={
          <>
            {canUpdate && status === "DRAFT" && (
              <Button disabled={busy} onClick={() => act("send", `${invoice.number} marked as sent`)}>
                <Send className="mr-1 h-4 w-4" /> Send to customer
              </Button>
            )}
            {canPay && ["SENT", "PARTIAL"].includes(status) && (
              <Button disabled={busy} onClick={() => setPaying(true)}>
                <CreditCard className="mr-1 h-4 w-4" /> Record payment
              </Button>
            )}
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="mr-1 h-4 w-4" /> Print / PDF
            </Button>
            {canUpdate && ["DRAFT", "SENT"].includes(status) && invoice.payments.length === 0 && (
              <Button variant="outline" disabled={busy} onClick={() => act("cancel", `${invoice.number} cancelled`)}>
                <Ban className="mr-1 h-4 w-4" /> Cancel
              </Button>
            )}
            {canDelete && ["DRAFT", "CANCELLED"].includes(status) && invoice.payments.length === 0 && (
              <Button variant="ghost" disabled={busy} onClick={remove} className="text-destructive">
                <Trash2 className="mr-1 h-4 w-4" /> Delete
              </Button>
            )}
          </>
        }
      />

      {paying && <RecordPaymentDialog kind="invoice" doc={invoice} onClose={() => setPaying(false)} onRecorded={reload} />}
    </div>
  );
}
