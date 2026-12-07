import { NextResponse } from "next/server";
import { authorize } from "@/lib/rbac";
import { logAction, inr } from "@/lib/audit";
import prisma from "@/lib/prisma";

async function handleApproveReject(req, params) {
  try {
    const { session, response: authResponse } = await authorize();
    if (authResponse) return authResponse;
    
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Only PROJECT_MANAGER and ADMIN can approve/reject
    if (!["PROJECT_MANAGER", "ADMIN"].includes(session.user.role)) {
      return NextResponse.json(
        { error: "Only project managers and admins can approve sales orders" },
        { status: 403 }
      );
    }

    // Await params in Next.js 15+
    const { id } = await params;
    const body = await req.json();
    
    let { action, note, status } = body;

    // Support payload mapping from the dashboard which sends { status: "approved" / "rejected" }
    if (status && !action) {
      const lowerStatus = status.toLowerCase();
      if (lowerStatus === "approved" || lowerStatus === "approve") {
        action = "approve";
      } else if (lowerStatus === "rejected" || lowerStatus === "reject") {
        action = "reject";
      }
    }

    console.log("Approve request - ID:", id, "Action:", action, "User:", session.user.email);

    if (!["approve", "reject"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid action. Use 'approve' or 'reject'" },
        { status: 400 }
      );
    }

    // Get the sales order
    const salesOrder = await prisma.salesOrder.findUnique({
      where: { id },
      include: {
        project: true,
        requestedBy: {
          select: { id: true, name: true, email: true }
        }
      }
    });

    // Check if the sales order exists and is pending
    if (!salesOrder) {
      return NextResponse.json(
        { error: "Sales order not found" },
        { status: 404 }
      );
    }

    // Manager can approve PENDING_APPROVAL. Admin can approve PENDING_APPROVAL or APPROVED.
    const allowedStatuses = session.user.role === "ADMIN" 
      ? ["PENDING_APPROVAL", "APPROVED"] 
      : ["PENDING_APPROVAL"];

    if (!allowedStatuses.includes(salesOrder.status)) {
      return NextResponse.json(
        { error: `This sales order status (${salesOrder.status}) cannot be processed by you` },
        { status: 400 }
      );
    }

    // Update sales order based on action and role
    let newStatus = action === "approve" ? "APPROVED" : "CANCELLED";
    
    if (action === "approve") {
      if (session.user.role === "ADMIN") {
        newStatus = "CONFIRMED";
      } else if (session.user.role === "PROJECT_MANAGER") {
        newStatus = "APPROVED";
      }
    }
    
    const updatedSalesOrder = await prisma.salesOrder.update({
      where: { id },
      data: {
        status: newStatus,
        approvedById: session.user.id,
        approvedAt: new Date(),
        approvalNote: note || (action === "approve" ? `Approved as ${session.user.role}` : "Rejected/Cancelled"),
      },
      include: {
        project: true,
        requestedBy: {
          select: { id: true, name: true, email: true, role: true }
        },
        approvedBy: {
          select: { id: true, name: true, email: true, role: true }
        }
      }
    });

    // Invalidate analytics cache
    const cache = (await import("@/lib/cache")).default;
    cache.clear();

    // Trigger project revenue sync if status is fully confirmed
    if (newStatus === "CONFIRMED" && updatedSalesOrder.projectId) {
      const { syncProjectFinancials } = await import("@/lib/financials");
      await syncProjectFinancials(updatedSalesOrder.projectId);
    }

    await logAction({
      user: session.user,
      action: newStatus === "CANCELLED" ? "REJECT" : "APPROVE",
      entity: "SalesOrder",
      entityId: updatedSalesOrder.id,
      summary: `${newStatus === "CANCELLED" ? "Rejected" : newStatus === "CONFIRMED" ? "Confirmed" : "Approved"} sales order ${updatedSalesOrder.number} (${inr(updatedSalesOrder.total)})`,
    });
    return NextResponse.json(updatedSalesOrder);
  } catch (error) {
    console.error("Error approving/rejecting sales order:", error);
    console.error("Error stack:", error.stack);
    return NextResponse.json(
      { error: "Failed to process sales order approval", details: error.message },
      { status: 500 }
    );
  }
}

export async function PATCH(req, context) {
  return handleApproveReject(req, context.params);
}

export async function PUT(req, context) {
  return handleApproveReject(req, context.params);
}
