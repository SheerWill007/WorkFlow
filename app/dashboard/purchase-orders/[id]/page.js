"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  MessageSquare,
  Plus,
  Send,
  Loader2,
  Info,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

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
    label: "Manager Approved (Pending Admin)",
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
  SENT: {
    label: "Sent",
    icon: Send,
    color: "bg-purple-500",
    textColor: "text-purple-600",
    bgColor: "bg-purple-500/10",
  },
  RECEIVED: {
    label: "Received",
    icon: CheckCircle2,
    color: "bg-orange-500",
    textColor: "text-orange-600",
    bgColor: "bg-orange-500/10",
  },
  DONE: {
    label: "Done",
    icon: CheckCircle2,
    color: "bg-green-500",
    textColor: "text-green-600",
    bgColor: "bg-green-500/10",
  },
  CANCELLED: {
    label: "Cancelled",
    icon: XCircle,
    color: "bg-red-500",
    textColor: "text-red-600",
    bgColor: "bg-red-500/10",
  },
};

// Activity action formatting configuration
const ACTIVITY_CONFIG = {
  CREATED: {
    label: "Created",
    icon: Plus,
    color: "bg-blue-500/10 text-blue-600 border-blue-200",
  },
  APPROVED: {
    label: "Approved",
    icon: CheckCircle2,
    color: "bg-green-500/10 text-green-600 border-green-200",
  },
  REJECTED: {
    label: "Rejected / Cancelled",
    icon: XCircle,
    color: "bg-red-500/10 text-red-600 border-red-200",
  },
  COMMENTED: {
    label: "Commented",
    icon: MessageSquare,
    color: "bg-slate-500/10 text-slate-600 border-slate-200",
  },
  TAGGED: {
    label: "Updated",
    icon: Info,
    color: "bg-indigo-500/10 text-indigo-600 border-indigo-200",
  },
};

export default function PurchaseOrderDetailPage() {
  const { data: session, status: authStatus } = useSession();
  const router = useRouter();
  const params = useParams();
  const poId = params.id;

  const [po, setPo] = useState(null);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  
  // Input states
  const [approvalNote, setApprovalNote] = useState("");
  const [newComment, setNewComment] = useState("");
  const [commentLoading, setCommentLoading] = useState(false);

  useEffect(() => {
    if (authStatus === "unauthenticated") {
      router.push("/login");
    }
  }, [authStatus, router]);

  useEffect(() => {
    if (authStatus === "authenticated" && poId) {
      fetchPurchaseOrder();
      fetchActivities();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run when these values change; the fetch helpers are recreated every render
  }, [authStatus, poId]);

  const fetchPurchaseOrder = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/purchase-orders/${poId}`);
      if (response.ok) {
        const data = await response.json();
        setPo(data);
      } else {
        console.error("Failed to fetch purchase order:", response.status);
      }
    } catch (error) {
      console.error("Error fetching purchase order details:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchActivities = async () => {
    try {
      const response = await fetch(`/api/purchase-orders/${poId}/activities`);
      if (response.ok) {
        const data = await response.json();
        setActivities(data);
      }
    } catch (error) {
      console.error("Error fetching purchase order activities:", error);
    }
  };

  // Helper selectors for custom note structure
  const getVendorName = () => {
    if (po?.partner?.name) return po.partner.name;
    if (po?.note) {
      const match = po.note.match(/Vendor:\s*(.*)/);
      if (match && match[1]) {
        return match[1].split("\n")[0];
      }
    }
    return "N/A";
  };

  const getProductName = () => {
    if (po?.note) {
      const match = po.note.match(/Product:\s*(.*)/);
      if (match && match[1]) {
        return match[1].split("\n")[0];
      }
    }
    return "N/A";
  };

  const getCleanNote = () => {
    if (!po?.note) return "";
    return po.note
      .split("\n")
      .filter((line) => !line.startsWith("Vendor:") && !line.startsWith("Product:"))
      .join("\n")
      .trim();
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

  // Handle Approve PO
  const handleApprove = async () => {
    if (!confirm("Are you sure you want to approve and confirm this purchase order?")) return;
    setActionLoading(true);
    try {
      const response = await fetch(`/api/purchase-orders/${poId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "CONFIRMED",
          note: approvalNote || "Purchase order approved and confirmed",
        }),
      });

      if (response.ok) {
        setApprovalNote("");
        fetchPurchaseOrder();
        fetchActivities();
      } else {
        const errorData = await response.json();
        alert(errorData.error || "Failed to approve purchase order");
      }
    } catch (error) {
      console.error("Error approving purchase order:", error);
      alert("An unexpected error occurred. Please try again.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Reject PO
  const handleReject = async () => {
    if (!confirm("Are you sure you want to reject and cancel this purchase order?")) return;
    setActionLoading(true);
    try {
      const response = await fetch(`/api/purchase-orders/${poId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "CANCELLED",
          note: approvalNote || "Purchase order rejected and cancelled",
        }),
      });

      if (response.ok) {
        setApprovalNote("");
        fetchPurchaseOrder();
        fetchActivities();
      } else {
        const errorData = await response.json();
        alert(errorData.error || "Failed to reject purchase order");
      }
    } catch (error) {
      console.error("Error rejecting purchase order:", error);
      alert("An unexpected error occurred. Please try again.");
    } finally {
      setActionLoading(false);
    }
  };

  // Add Comment Activity
  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    setCommentLoading(true);
    try {
      const response = await fetch(`/api/purchase-orders/${poId}/activities`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "COMMENTED",
          comment: newComment,
        }),
      });

      if (response.ok) {
        setNewComment("");
        fetchActivities();
      } else {
        const errorData = await response.json();
        alert(errorData.error || "Failed to post comment");
      }
    } catch (error) {
      console.error("Error posting comment:", error);
      alert("An unexpected error occurred. Please try again.");
    } finally {
      setCommentLoading(false);
    }
  };

  if (authStatus === "loading" || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  if (!po) {
    return (
      <div className="container mx-auto p-6 max-w-4xl text-center">
        <FileText className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
        <h2 className="text-2xl font-bold mb-2">Purchase Order Not Found</h2>
        <p className="text-muted-foreground mb-6">
          The purchase order you are looking for does not exist or has been deleted.
        </p>
        <Button onClick={() => router.push("/dashboard/purchase-orders")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Purchase Orders
        </Button>
      </div>
    );
  }

  const statusConfig = STATUS_CONFIG[po.status] || STATUS_CONFIG.DRAFT;
  const StatusIcon = statusConfig.icon;

  // Authorization checks based on role:
  const isManager = session?.user?.role === "PROJECT_MANAGER";
  const isAdmin = session?.user?.role === "ADMIN" || session?.user?.role === "FINANCE";

  const isAuthorizedToApprove =
    (isManager && (po.status === "DRAFT" || po.status === "PENDING_APPROVAL" || !po.status)) ||
    (isAdmin && (po.status === "DRAFT" || po.status === "PENDING_APPROVAL" || po.status === "APPROVED" || !po.status));

  const isPendingApproval = po.status === "DRAFT" || po.status === "PENDING_APPROVAL" || po.status === "APPROVED" || !po.status;

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-7xl">
      {/* Breadcrumb / Top Bar */}
      <div className="flex items-center justify-between pb-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push("/dashboard/purchase-orders")}
          className="gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Purchase Orders
        </Button>
        <div className="text-sm text-muted-foreground">
          Created: {formatDate(po.createdAt)}
        </div>
      </div>

      {/* Main Hero Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 bg-card border border-border/40 rounded-xl shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">{po.number}</h1>
            <Badge variant="outline" className={cn("text-xs py-1 px-2.5 font-semibold", statusConfig.bgColor, statusConfig.textColor)}>
              <StatusIcon className="h-3.5 w-3.5 mr-1" />
              {statusConfig.label}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Product Category / Main Item: <span className="font-semibold text-foreground">{getProductName()}</span>
          </p>
        </div>
        <div className="flex flex-col md:items-end justify-center">
          <div className="text-xs text-muted-foreground">Grand Total</div>
          <div className="text-3xl font-black text-orange-600">{formatCurrency(po.total)}</div>
          <div className="text-xs text-muted-foreground mt-0.5">{po.currency} (All Taxes Included)</div>
        </div>
      </div>

      {/* Columns Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Main details (2/3 width) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Metadata Card */}
          <Card className="border-border/40 shadow-sm">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-lg flex items-center gap-2">
                <Info className="h-4 w-4 text-primary" /> Purchase Order Overview
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <Building2 className="h-5 w-5 text-muted-foreground mt-0.5" />
                  <div>
                    <div className="text-xs text-muted-foreground">Vendor / Supplier</div>
                    <div className="font-bold text-sm">{getVendorName()}</div>
                    {po.partner?.email && (
                      <div className="text-xs text-muted-foreground">{po.partner.email}</div>
                    )}
                    {po.partner?.phone && (
                      <div className="text-xs text-muted-foreground">{po.partner.phone}</div>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <User className="h-5 w-5 text-muted-foreground mt-0.5" />
                  <div>
                    <div className="text-xs text-muted-foreground">Requested By</div>
                    <div className="font-semibold text-sm">{po.requestedBy?.name || "Unknown"}</div>
                    <div className="text-xs text-muted-foreground">{po.requestedBy?.email}</div>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <FileText className="h-5 w-5 text-muted-foreground mt-0.5" />
                  <div>
                    <div className="text-xs text-muted-foreground">Project Assignment</div>
                    {po.project ? (
                      <div>
                        <div className="font-bold text-sm text-primary hover:underline cursor-pointer" onClick={() => router.push(`/dashboard/projects/${po.project.id}`)}>
                          {po.project.name}
                        </div>
                        {po.project.code && (
                          <div className="text-xs text-muted-foreground">Code: {po.project.code}</div>
                        )}
                        {po.project.manager && (
                          <div className="text-xs text-muted-foreground">PM: {po.project.manager.name}</div>
                        )}
                      </div>
                    ) : (
                      <div className="text-sm font-medium text-muted-foreground">No Project Linked</div>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Calendar className="h-5 w-5 text-muted-foreground mt-0.5" />
                  <div>
                    <div className="text-xs text-muted-foreground">Procurement Timeline</div>
                    <div className="text-sm font-medium">
                      Order Date: <span className="font-semibold">{new Date(po.date).toLocaleDateString("en-IN")}</span>
                    </div>
                    {po.expectedDate && (
                      <div className="text-xs text-muted-foreground">
                        Expected Delivery: {new Date(po.expectedDate).toLocaleDateString("en-IN")}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Line Items Card */}
          <Card className="border-border/40 shadow-sm overflow-hidden">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-lg">Line Items</CardTitle>
              <CardDescription>Itemized request details for this order</CardDescription>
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
                    {po.lines && po.lines.length > 0 ? (
                      po.lines.map((line) => (
                        <tr key={line.id} className="hover:bg-muted/10 transition-colors">
                          <td className="py-3 px-4 font-medium max-w-[200px] break-words">
                            {line.description || line.product?.name || "Product Item"}
                            {line.product?.sku && (
                              <div className="text-xs text-muted-foreground">SKU: {line.product.sku}</div>
                            )}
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
                          No line items found for this purchase order.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Activity Logs / Audit Trail Card */}
          <Card className="border-border/40 shadow-sm">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-lg">Activity History & Audit Logs</CardTitle>
              <CardDescription>Track state changes and team communications</CardDescription>
            </CardHeader>
            <CardContent className="pt-6 space-y-6">
              {/* Timeline list */}
              <div className="space-y-4 relative before:absolute before:inset-y-0 before:left-[17px] before:w-[2px] before:bg-muted">
                {activities.length > 0 ? (
                  activities.map((act) => {
                    const actConfig = ACTIVITY_CONFIG[act.action] || ACTIVITY_CONFIG.COMMENTED;
                    const ActIcon = actConfig.icon;

                    return (
                      <div key={act.id} className="flex gap-4 items-start relative group">
                        {/* Icon Node */}
                        <div className={cn("flex items-center justify-center h-9 w-9 rounded-full border bg-background z-10 transition-shadow group-hover:shadow", actConfig.color)}>
                          <ActIcon className="h-4 w-4" />
                        </div>
                        {/* Content bubble */}
                        <div className="flex-1 bg-muted/30 border border-border/20 rounded-lg p-3 hover:bg-muted/40 transition-colors">
                          <div className="flex items-center justify-between mb-1 gap-2 flex-wrap">
                            <span className="text-xs font-bold text-foreground">
                              {act.user?.name || "System"} 
                              <span className="text-muted-foreground font-normal text-[11px] ml-1.5">
                                ({act.user?.role || "SYSTEM"})
                              </span>
                            </span>
                            <span className="text-[10px] text-muted-foreground">{formatDate(act.createdAt)}</span>
                          </div>
                          {act.comment && (
                            <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">{act.comment}</p>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center py-4 text-sm text-muted-foreground">
                    No activities logged yet.
                  </div>
                )}
              </div>

              {/* Add Comment Form */}
              <form onSubmit={handleAddComment} className="pt-4 border-t border-border/40 space-y-3">
                <Label htmlFor="comment-input" className="text-xs font-semibold">Post Activity Update / Comment</Label>
                <div className="flex gap-2">
                  <Input
                    id="comment-input"
                    placeholder="Ask a question or leave a note..."
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    disabled={commentLoading}
                    className="flex-1"
                    required
                  />
                  <Button type="submit" size="sm" disabled={commentLoading || !newComment.trim()}>
                    {commentLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Send className="h-4 w-4 mr-2" /> Post
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Summary & Approval Control Panel */}
        <div className="space-y-6">
          {/* Cost Sheet Summary Card */}
          <Card className="border-border/40 shadow-sm bg-muted/10">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-lg">Procurement Details</CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              <div className="space-y-2.5">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Untaxed Subtotal:</span>
                  <span className="font-semibold font-mono text-foreground">{formatCurrency(po.subtotal)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Tax Total:</span>
                  <span className="font-semibold font-mono text-foreground">{formatCurrency(po.taxTotal)}</span>
                </div>
                <Separator className="my-2" />
                <div className="flex justify-between items-baseline">
                  <span className="text-sm font-bold text-foreground">Grand Total:</span>
                  <span className="text-2xl font-black font-mono text-orange-600">{formatCurrency(po.total)}</span>
                </div>
              </div>

              {po.note && getCleanNote() && (
                <div className="pt-4 border-t border-border/40">
                  <div className="text-xs font-semibold text-muted-foreground mb-1">Requester Notes:</div>
                  <div className="text-sm bg-card p-3 rounded border border-border/20 text-muted-foreground whitespace-pre-wrap">
                    {getCleanNote()}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Approval Control Box */}
          <Card className="border-border/40 shadow-sm">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-lg flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" /> Approval Decision
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              {/* Approval status banner */}
              {!isPendingApproval ? (
                <div className={cn("p-4 rounded-lg border text-sm flex flex-col gap-2", 
                  po.status === "CONFIRMED" || po.status === "APPROVED" || po.status === "DONE"
                    ? "bg-green-50 text-green-800 border-green-200"
                    : "bg-red-50 text-red-800 border-red-200"
                )}>
                  <div className="font-bold flex items-center gap-2">
                    {po.status === "CONFIRMED" || po.status === "APPROVED" || po.status === "DONE" ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" /> Purchase Order Confirmed
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" /> Purchase Order Cancelled
                      </>
                    )}
                  </div>
                  {po.approvedBy && (
                    <div className="text-xs">
                      Handled by: <span className="font-semibold">{po.approvedBy.name}</span> ({po.approvedBy.email})
                    </div>
                  )}
                  {po.approvedAt && (
                    <div className="text-[11px] opacity-90">
                      Processed on: {formatDate(po.approvedAt)}
                    </div>
                  )}
                  {po.approvalNote && (
                    <div className="mt-2 pt-2 border-t border-current/10 text-xs italic font-medium whitespace-pre-wrap">
                      &ldquo;{po.approvalNote}&rdquo;
                    </div>
                  )}
                </div>
              ) : isAuthorizedToApprove ? (
                /* Authorized User Actions (Approve/Reject Form) */
                <div className="space-y-4">
                  <div className="text-xs text-muted-foreground leading-relaxed">
                    {po.status === "APPROVED" ? (
                      <span>This order is approved by Manager. You can now perform the final **Admin Confirmation**.</span>
                    ) : isManager ? (
                      <span>You have Manager permissions. Approving will transition this to **Manager Approved** status, pending Admin confirmation.</span>
                    ) : (
                      <span>You have Admin/Finance permissions. Approving will transition this to **Fully Confirmed** status.</span>
                    )}
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="approval-note" className="text-xs font-semibold">Approval / Rejection Note</Label>
                    <Textarea
                      id="approval-note"
                      placeholder="Add specific comments, reasons, or details..."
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
                      {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Cancel / Reject"}
                    </Button>
                    <Button
                      onClick={handleApprove}
                      disabled={actionLoading}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold"
                    >
                      {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                        isManager ? "Approve (Manager)" : "Confirm (Admin)"
                      )}
                    </Button>
                  </div>
                </div>
              ) : (
                /* Unauthorized message */
                <div className="text-center py-6 text-muted-foreground space-y-3">
                  <Clock className="h-10 w-10 mx-auto text-muted-foreground/60 animate-pulse" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground">Awaiting Review</p>
                    <p className="text-xs leading-relaxed max-w-[240px] mx-auto">
                      {po.status === "APPROVED" ? (
                        <span>Currently awaiting final **Admin Confirmation**. Only administrators can finalize.</span>
                      ) : (
                        <span>Currently awaiting **Manager Approval**. Only project managers or admins can approve.</span>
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
