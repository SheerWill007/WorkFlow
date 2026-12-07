"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft,
  Calendar,
  Building2,
  User,
  DollarSign,
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  Info,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { hasPermission } from "@/lib/permissions.mjs";
import { sendJson } from "@/lib/use-fetch";

// Status configuration for badges
const STATUS_CONFIG = {
  DRAFT: {
    label: "Draft",
    icon: FileText,
    color: "bg-slate-500",
    textColor: "text-slate-600",
    bgColor: "bg-slate-500/10",
  },
  PENDING_APPROVAL: {
    label: "Pending Manager Approval",
    icon: Clock,
    color: "bg-orange-500",
    textColor: "text-orange-600",
    bgColor: "bg-orange-500/10",
  },
  APPROVED: {
    label: "Manager Approved (Pending Admin Confirmation)",
    icon: Clock,
    color: "bg-blue-500",
    textColor: "text-blue-600",
    bgColor: "bg-blue-500/10",
  },
  CONFIRMED: {
    label: "Confirmed (Fully Approved)",
    icon: CheckCircle2,
    color: "bg-green-500",
    textColor: "text-green-600",
    bgColor: "bg-green-500/10",
  },
  CANCELLED: {
    label: "Cancelled / Rejected",
    icon: XCircle,
    color: "bg-red-500",
    textColor: "text-red-600",
    bgColor: "bg-red-500/10",
  },
};

export default function SalesOrderDetailPage() {
  const { data: session, status: authStatus } = useSession();
  const router = useRouter();
  const params = useParams();
  const soId = params.id;

  const [so, setSo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [approvalNote, setApprovalNote] = useState("");

  useEffect(() => {
    if (authStatus === "unauthenticated") {
      router.push("/login");
    }
  }, [authStatus, router]);

  useEffect(() => {
    if (authStatus === "authenticated" && soId) {
      fetchSalesOrder();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run when these values change; the fetch helpers are recreated every render
  }, [authStatus, soId]);

  const fetchSalesOrder = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/sales-orders/${soId}`);
      if (response.ok) {
        const data = await response.json();
        setSo(data);
      } else {
        console.error("Failed to fetch sales order:", response.status);
      }
    } catch (error) {
      console.error("Error fetching sales order details:", error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    if (!amount) return "₹0.00";
    return `₹${parseFloat(amount).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Invoice everything on this order in one step, then open the draft invoice.
  const handleCreateInvoice = async () => {
    setActionLoading(true);
    try {
      const invoice = await sendJson("/api/invoices", "POST", { fromSalesOrderId: so.id });
      toast.success(`${invoice.number} created as a draft`);
      router.push(`/dashboard/invoices/${invoice.id}`);
    } catch (err) {
      toast.error(err.message);
      setActionLoading(false);
    }
  };

  // Handle Approve (PATCH)
  const handleApprove = async () => {
    const isManager = session?.user?.role === "PROJECT_MANAGER";
    const isAdmin = session?.user?.role === "ADMIN";
    const decisionMessage = isManager 
      ? "Are you sure you want to approve this sales order? It will be forwarded to the Admin for final confirmation."
      : "Are you sure you want to fully confirm and approve this sales order?";

    if (!confirm(decisionMessage)) return;

    setActionLoading(true);
    try {
      // We call the approve endpoint
      const response = await fetch(`/api/sales-orders/${soId}/approve`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "approve",
          note: approvalNote || `Approved by ${session.user.name} (${session.user.role})`,
        }),
      });

      if (response.ok) {
        setApprovalNote("");
        fetchSalesOrder();
      } else {
        const errorData = await response.json();
        alert(errorData.error || "Failed to process sales order approval");
      }
    } catch (error) {
      console.error("Error approving sales order:", error);
      alert("An unexpected error occurred. Please try again.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Reject (PATCH)
  const handleReject = async () => {
    if (!confirm("Are you sure you want to reject and cancel this sales order?")) return;
    setActionLoading(true);
    try {
      const response = await fetch(`/api/sales-orders/${soId}/approve`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reject",
          note: approvalNote || `Rejected/Cancelled by ${session.user.name} (${session.user.role})`,
        }),
      });

      if (response.ok) {
        setApprovalNote("");
        fetchSalesOrder();
      } else {
        const errorData = await response.json();
        alert(errorData.error || "Failed to reject sales order");
      }
    } catch (error) {
      console.error("Error rejecting sales order:", error);
      alert("An unexpected error occurred. Please try again.");
    } finally {
      setActionLoading(false);
    }
  };

  if (authStatus === "loading" || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  if (!so) {
    return (
      <div className="container mx-auto p-6 max-w-4xl text-center">
        <FileText className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
        <h2 className="text-2xl font-bold mb-2">Sales Order Not Found</h2>
        <p className="text-muted-foreground mb-6">
          The sales order you are looking for does not exist or has been deleted.
        </p>
        <Button onClick={() => router.push("/dashboard/sales-orders")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Sales Orders
        </Button>
      </div>
    );
  }

  const statusConfig = STATUS_CONFIG[so.status] || STATUS_CONFIG.DRAFT;
  const StatusIcon = statusConfig.icon;

  // Authorization checks based on user role and order status:
  const isManager = session?.user?.role === "PROJECT_MANAGER";
  const isAdmin = session?.user?.role === "ADMIN";

  // Managers can approve if status is DRAFT or PENDING_APPROVAL
  // Admins can approve if status is DRAFT, PENDING_APPROVAL, or APPROVED
  const isAuthorizedToApprove =
    (isManager && (so.status === "PENDING_APPROVAL" || so.status === "DRAFT")) ||
    (isAdmin && (so.status === "PENDING_APPROVAL" || so.status === "APPROVED" || so.status === "DRAFT"));

  const isPendingApproval = so.status === "DRAFT" || so.status === "PENDING_APPROVAL" || so.status === "APPROVED";

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-7xl">
      {/* Top Bar */}
      <div className="flex items-center justify-between pb-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push("/dashboard/sales-orders")}
          className="gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Sales Orders
        </Button>
        <div className="text-sm text-muted-foreground">
          Requested: {formatDate(so.createdAt)}
        </div>
      </div>

      {/* Hero Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 bg-card border border-border/40 rounded-xl shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">{so.number}</h1>
            <Badge variant="outline" className={cn("text-xs py-1 px-2.5 font-semibold", statusConfig.bgColor, statusConfig.textColor)}>
              <StatusIcon className="h-3.5 w-3.5 mr-1" />
              {statusConfig.label}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Currency: <span className="font-semibold text-foreground">{so.currency}</span>
          </p>
        </div>
        <div className="flex flex-col md:items-end justify-center">
          <div className="text-xs text-muted-foreground">Total Revenue Value</div>
          <div className="text-3xl font-black text-green-600">{formatCurrency(so.total)}</div>
          <div className="text-xs text-muted-foreground mt-0.5">Includes taxes & service lines</div>
        </div>
      </div>

      {/* Grid Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-6">
          {/* Order Overview Card */}
          <Card className="border-border/40 shadow-sm">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-lg flex items-center gap-2">
                <Info className="h-4 w-4 text-primary" /> Sales Order Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <Building2 className="h-5 w-5 text-muted-foreground mt-0.5" />
                  <div>
                    <div className="text-xs text-muted-foreground">Client Name</div>
                    <div className="font-bold text-sm">{so.partner?.name || "N/A"}</div>
                    {so.partner?.email && (
                      <div className="text-xs text-muted-foreground">{so.partner.email}</div>
                    )}
                    {so.partner?.phone && (
                      <div className="text-xs text-muted-foreground">{so.partner.phone}</div>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <User className="h-5 w-5 text-muted-foreground mt-0.5" />
                  <div>
                    <div className="text-xs text-muted-foreground">Sales Requester</div>
                    <div className="font-semibold text-sm">{so.requestedBy?.name || "N/A"}</div>
                    <div className="text-xs text-muted-foreground">{so.requestedBy?.email}</div>
                    {so.requestedBy?.role && (
                      <Badge variant="outline" className="text-[10px] mt-1 uppercase font-semibold">
                        {so.requestedBy.role}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <FileText className="h-5 w-5 text-muted-foreground mt-0.5" />
                  <div>
                    <div className="text-xs text-muted-foreground">Linked Project</div>
                    {so.project ? (
                      <div>
                        <div className="font-bold text-sm text-primary hover:underline cursor-pointer" onClick={() => router.push(`/dashboard/projects/${so.project.id}`)}>
                          {so.project.name}
                        </div>
                        {so.project.code && (
                          <div className="text-xs text-muted-foreground">Code: {so.project.code}</div>
                        )}
                        {so.project.manager && (
                          <div className="text-xs text-muted-foreground">PM: {so.project.manager.name}</div>
                        )}
                      </div>
                    ) : (
                      <div className="text-sm font-medium text-muted-foreground">No Project Associated</div>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Calendar className="h-5 w-5 text-muted-foreground mt-0.5" />
                  <div>
                    <div className="text-xs text-muted-foreground">Billing Dates</div>
                    <div className="text-sm font-medium">
                      Order Date: <span className="font-semibold">{new Date(so.date).toLocaleDateString("en-IN")}</span>
                    </div>
                    {so.validUntil && (
                      <div className="text-xs text-muted-foreground">
                        Valid Until: {new Date(so.validUntil).toLocaleDateString("en-IN")}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Line Items Table Card */}
          <Card className="border-border/40 shadow-sm overflow-hidden">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-lg">Line Items</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-muted-foreground bg-muted/50 uppercase border-b border-border/40">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Description</th>
                      <th className="py-3 px-4 font-semibold text-center">Quantity</th>
                      <th className="py-3 px-4 font-semibold text-center">Unit</th>
                      <th className="py-3 px-4 font-semibold text-right">Unit Price</th>
                      <th className="py-3 px-4 font-semibold text-center">Taxes</th>
                      <th className="py-3 px-4 font-semibold text-right">Total Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {so.lines && so.lines.length > 0 ? (
                      so.lines.map((line) => (
                        <tr key={line.id} className="hover:bg-muted/10 transition-colors">
                          <td className="py-3 px-4 font-medium max-w-[200px] break-words">
                            {line.description || line.product?.name || "Product Item"}
                          </td>
                          <td className="py-3 px-4 text-center">{parseFloat(line.quantity)}</td>
                          <td className="py-3 px-4 text-center text-muted-foreground">{line.unit || "Unit"}</td>
                          <td className="py-3 px-4 text-right font-mono">{formatCurrency(line.unitPrice)}</td>
                          <td className="py-3 px-4 text-center font-mono">
                            {line.taxPercent ? `${parseFloat(line.taxPercent)}%` : "0%"}
                          </td>
                          <td className="py-3 px-4 text-right font-bold font-mono text-foreground">
                            {formatCurrency(line.amount)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="6" className="py-8 text-center text-muted-foreground">
                          No line items found for this sales order.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right 1 Column */}
        <div className="space-y-6">
          {/* Finance Cost Card */}
          <Card className="border-border/40 shadow-sm bg-muted/10">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-lg">Revenue Accounting</CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              <div className="space-y-2.5">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal (Untaxed):</span>
                  <span className="font-semibold font-mono text-foreground">{formatCurrency(so.subtotal)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Taxes Total:</span>
                  <span className="font-semibold font-mono text-foreground">{formatCurrency(so.taxTotal)}</span>
                </div>
                <Separator className="my-2" />
                <div className="flex justify-between items-baseline">
                  <span className="text-sm font-bold text-foreground">Total Revenue:</span>
                  <span className="text-2xl font-black font-mono text-green-600">{formatCurrency(so.total)}</span>
                </div>
              </div>

              {so.note && (
                <div className="pt-4 border-t border-border/40">
                  <div className="text-xs font-semibold text-muted-foreground mb-1">Requester Comments / Terms:</div>
                  <div className="text-sm bg-card p-3 rounded border border-border/20 text-muted-foreground whitespace-pre-wrap">
                    {so.note}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Hierarchical Approval Box */}
          <Card className="border-border/40 shadow-sm">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-lg flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" /> Approval Status & Control
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              {!isPendingApproval ? (
                /* Fully Processed Display (Confirmed or Cancelled) */
                <div className={cn("p-4 rounded-lg border text-sm flex flex-col gap-2", 
                  so.status === "CONFIRMED"
                    ? "bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/25"
                    : "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/25"
                )}>
                  <div className="font-bold flex items-center gap-2">
                    {so.status === "CONFIRMED" ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" /> Sales Order Fully Confirmed
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" /> Sales Order Cancelled/Rejected
                      </>
                    )}
                  </div>
                  {so.approvedBy && (
                    <div className="text-xs">
                      Confirmed by: <span className="font-semibold">{so.approvedBy.name}</span> ({so.approvedBy.email})
                    </div>
                  )}
                  {so.approvedAt && (
                    <div className="text-[11px] opacity-90">
                      Processed on: {formatDate(so.approvedAt)}
                    </div>
                  )}
                  {so.approvalNote && (
                    <div className="mt-2 pt-2 border-t border-current/10 text-xs italic font-medium whitespace-pre-wrap">
                      &ldquo;{so.approvalNote}&rdquo;
                    </div>
                  )}
                  {so.status === "CONFIRMED" && hasPermission(session?.user?.role, "invoices", "create") && (
                    <Button size="sm" className="mt-2 w-fit" disabled={actionLoading} onClick={handleCreateInvoice}>
                      Create invoice for this order
                    </Button>
                  )}
                </div>
              ) : isAuthorizedToApprove ? (
                /* Action Options Panel */
                <div className="space-y-4">
                  <div className="text-xs text-muted-foreground leading-relaxed">
                    {so.status === "PENDING_APPROVAL" && isManager && (
                      <span>You have Manager permissions. Approving will transition this to **Manager Approved** status, pending final Admin confirmation.</span>
                    )}
                    {so.status === "PENDING_APPROVAL" && isAdmin && (
                      <span>You have Admin permissions. Approving will transition this directly to **Fully Confirmed** status.</span>
                    )}
                    {so.status === "APPROVED" && isAdmin && (
                      <span>This has been approved by the Manager. You can now perform the final **Admin Confirmation**.</span>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="approval-note" className="text-xs font-semibold">Approval Remarks</Label>
                    <Textarea
                      id="approval-note"
                      placeholder="Add remarks or justification..."
                      value={approvalNote}
                      onChange={(e) => setApprovalNote(e.target.value)}
                      disabled={actionLoading}
                      rows={3}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <Button
                      variant="outline"
                      onClick={handleReject}
                      disabled={actionLoading}
                      className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 font-semibold"
                    >
                      {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Reject / Cancel"}
                    </Button>
                    <Button
                      onClick={handleApprove}
                      disabled={actionLoading}
                      className="bg-green-600 hover:bg-green-700 text-white font-bold"
                    >
                      {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                        isManager ? "Approve (Manager)" : "Confirm (Admin)"
                      )}
                    </Button>
                  </div>
                </div>
              ) : (
                /* Unauthorized review display */
                <div className="text-center py-6 text-muted-foreground space-y-3">
                  <Clock className="h-10 w-10 mx-auto text-muted-foreground/60 animate-pulse" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground">Awaiting Review</p>
                    <p className="text-xs leading-relaxed max-w-[240px] mx-auto">
                      {so.status === "PENDING_APPROVAL" && (
                        <span>Currently awaiting **Manager Approval**. Only Project Managers or Admins can approve it.</span>
                      )}
                      {so.status === "APPROVED" && (
                        <span>Approved by Manager. Currently awaiting **Admin Confirmation** to finalize.</span>
                      )}
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
