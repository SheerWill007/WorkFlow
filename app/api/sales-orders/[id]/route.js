import { NextResponse } from "next/server";
import { authorize } from "@/lib/rbac";
import { logAction, inr } from "@/lib/audit";
import prisma from "@/lib/prisma";
import { syncProjectFinancials } from "@/lib/financials";

/**
 * GET /api/sales-orders/[id]
 * Get sales order details
 */
export async function GET(req, { params }) {
  try {
    const { session, response: authResponse } = await authorize();
    if (authResponse) return authResponse;
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const salesOrder = await prisma.salesOrder.findUnique({
      where: { id },
      include: {
        partner: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            address: true,
          },
        },
        project: {
          select: {
            id: true,
            name: true,
            code: true,
            managerId: true,
            manager: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        requestedBy: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
        approvedBy: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
        lines: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
              },
            },
          },
        },
      },
    });

    if (!salesOrder) {
      return NextResponse.json({ error: "Sales order not found" }, { status: 404 });
    }

    return NextResponse.json(salesOrder);
  } catch (error) {
    console.error("Error fetching sales order detail:", error);
    return NextResponse.json(
      { error: "Failed to fetch sales order", details: error.message },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/sales-orders/[id]
 * Update sales order status or details
 */
export async function PATCH(req, { params }) {
  try {
    const { session, response: authResponse } = await authorize();
    if (authResponse) return authResponse;
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await req.json();
    const { status, note } = body;

    const salesOrder = await prisma.salesOrder.findUnique({
      where: { id },
      include: {
        requestedBy: true,
        project: true,
      },
    });

    if (!salesOrder) {
      return NextResponse.json({ error: "Sales order not found" }, { status: 404 });
    }

    // Role-based permission checks with multi-step hierarchy:
    // Only PROJECT_MANAGER and ADMIN can approve/reject.
    if (!["PROJECT_MANAGER", "ADMIN"].includes(session.user.role)) {
      return NextResponse.json(
        { error: "Forbidden - Insufficient permissions to modify this sales order" },
        { status: 403 }
      );
    }

    const updateData = {};
    if (status) {
      const upperStatus = status.toUpperCase();
      let targetStatus = upperStatus;

      // Hierarchy validation logic:
      if (upperStatus === "CONFIRMED" || upperStatus === "APPROVED") {
        if (session.user.role === "PROJECT_MANAGER") {
          // If approved by manager, transition status to APPROVED (manager-approved, waiting for admin approval)
          targetStatus = "APPROVED";
        } else if (session.user.role === "ADMIN") {
          // Admin has supreme authority and can confirm directly
          targetStatus = "CONFIRMED";
        }
      } else if (upperStatus === "CANCELLED" || upperStatus === "REJECTED") {
        targetStatus = "CANCELLED";
      }

      updateData.status = targetStatus;
      updateData.approvedById = session.user.id;
      updateData.approvedAt = new Date();
      updateData.approvalNote = note || `${session.user.role} updated status to ${targetStatus}`;
    }

    if (note !== undefined && !status) {
      updateData.note = note;
    }

    const updatedSalesOrder = await prisma.salesOrder.update({
      where: { id },
      data: updateData,
      include: {
        partner: true,
        project: true,
        requestedBy: {
          select: { id: true, name: true, email: true, role: true },
        },
        approvedBy: {
          select: { id: true, name: true, email: true, role: true },
        },
        lines: {
          include: {
            product: true,
          },
        },
      },
    });

    // Invalidate dashboard cache
    const cache = (await import("@/lib/cache")).default;
    cache.clear();

    // Sum project financials if status is fully CONFIRMED
    if (updatedSalesOrder.status === "CONFIRMED" && updatedSalesOrder.projectId) {
      await syncProjectFinancials(updatedSalesOrder.projectId);
    }

    await logAction({ user: session.user, action: "STATUS", entity: "SalesOrder", entityId: updatedSalesOrder.id, summary: `Set sales order ${updatedSalesOrder.number} to ${updatedSalesOrder.status.replace("_", " ").toLowerCase()}` });
    return NextResponse.json(updatedSalesOrder);
  } catch (error) {
    console.error("Error updating sales order:", error);
    return NextResponse.json(
      { error: "Failed to update sales order", details: error.message },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/sales-orders/[id]
 * Delete a draft sales order
 */
export async function DELETE(req, { params }) {
  try {
    const { session, response: authResponse } = await authorize();
    if (authResponse) return authResponse;
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const salesOrder = await prisma.salesOrder.findUnique({
      where: { id },
    });

    if (!salesOrder) {
      return NextResponse.json({ error: "Sales order not found" }, { status: 404 });
    }

    if (salesOrder.status !== "DRAFT") {
      return NextResponse.json(
        { error: "Only draft sales orders can be deleted" },
        { status: 400 }
      );
    }

    // Permission check: admin or the creator of the sales order
    const isAuthorized =
      session.user.role === "ADMIN" ||
      salesOrder.requestedById === session.user.id;

    if (!isAuthorized) {
      return NextResponse.json(
        { error: "Forbidden - Insufficient permissions to delete this sales order" },
        { status: 403 }
      );
    }

    await prisma.$transaction([
      prisma.salesOrderLine.deleteMany({
        where: { salesOrderId: id },
      }),
      prisma.salesOrder.delete({
        where: { id },
      }),
    ]);

    // Clear analytics cache
    const cache = (await import("@/lib/cache")).default;
    cache.clear();

    await logAction({ user: session.user, action: "DELETE", entity: "SalesOrder", entityId: id, summary: `Deleted sales order ${salesOrder.number}` });
    return NextResponse.json({ success: true, message: "Sales order deleted successfully" });
  } catch (error) {
    console.error("Error deleting sales order:", error);
    return NextResponse.json(
      { error: "Failed to delete sales order", details: error.message },
      { status: 500 }
    );
  }
}
