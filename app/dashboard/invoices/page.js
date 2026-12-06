"use client";

import { useSession } from "next-auth/react";
import DocumentList from "@/components/finance/DocumentList";
import { PageError, PageLoading } from "@/components/PageState";
import { hasPermission } from "@/lib/permissions.mjs";
import { useFetch } from "@/lib/use-fetch";

export default function InvoicesPage() {
  const { data: session } = useSession();
  const { data, error, loading } = useFetch("/api/invoices");

  if (error) return <PageError message={error} />;
  if (loading || !data) return <PageLoading label="Loading invoices" />;

  return (
    <DocumentList
      kind="invoice"
      docs={data}
      title="Customer invoices"
      description="What customers owe you, and what they've paid."
      newHref="/dashboard/invoices/new"
      canCreate={hasPermission(session?.user?.role, "invoices", "create")}
    />
  );
}
