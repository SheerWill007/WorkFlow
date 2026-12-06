"use client";

import { useSession } from "next-auth/react";
import DocumentList from "@/components/finance/DocumentList";
import { PageError, PageLoading } from "@/components/PageState";
import { hasPermission } from "@/lib/permissions.mjs";
import { useFetch } from "@/lib/use-fetch";

export default function VendorBillsPage() {
  const { data: session } = useSession();
  const { data, error, loading } = useFetch("/api/vendor-bills");

  if (error) return <PageError message={error} />;
  if (loading || !data) return <PageLoading label="Loading vendor bills" />;

  return (
    <DocumentList
      kind="bill"
      docs={data}
      title="Vendor bills"
      description="What you owe suppliers, and what you've paid."
      newHref="/dashboard/vendor-bills/new"
      canCreate={hasPermission(session?.user?.role, "vendorBills", "create")}
    />
  );
}
