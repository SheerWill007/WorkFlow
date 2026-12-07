import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { canManageProject, authorize } from "@/lib/rbac";
import { logAction, inr } from "@/lib/audit";
import { syncProjectFinancials } from "@/lib/financials";

/**
 * GET /api/purchase-orders/[id]
 * Get purchase order details
 */
export async function GET(req, { params }) {
  try {
    const { session, response: authResponse } = await authorize();
    if (authResponse) return authResponse;
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const purchaseOrder = await prisma.purchaseOrder.findUnique({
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
          },
        },
        approvedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        linkedSalesOrder: {
          select: {
            id: true,
            number: true,
            total: true,
            status: true,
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

    if (!purchaseOrder) {
      return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    }

    return NextResponse.json(purchaseOrder);
  } catch (error) {
    console.error("Error fetching purchase order detail:", error);
    return NextResponse.json(
      { error: "Failed to fetch purchase order", details: error.message },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/purchase-orders/[id]
 * Update purchase order status or note (approval workflow)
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

    // Fetch existing purchase order
    const purchaseOrder = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        project: true,
      },
    });

    if (!purchaseOrder) {
      return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    }

    // Role-based permission checks:
    // Only Admin, Finance, or the Project Manager managing this PO's project can modify the status.
    let isAuthorized = false;

    if (session.user.role === "ADMIN" || session.user.role === "FINANCE") {
      isAuthorized = true;
    } else if (session.user.role === "PROJECT_MANAGER" && purchaseOrder.projectId) {
      // Check if this PM manages the project associated with the PO
      const isPM = await canManageProject(session.user.id, purchaseOrder.projectId, prisma);
      if (isPM) {
        isAuthorized = true;
      }
    }

    if (!isAuthorized) {
      return NextResponse.json(
        { error: "Forbidden - Insufficient permissions to modify this purchase order" },
        { status: 403 }
      );
    }

    const updateData = {};
    if (status) {
      const upperStatus = status.toUpperCase();
      let targetStatus = upperStatus;
      const currentStatus = purchaseOrder.status;

      // Hierarchy validation logic:
      // Manager can transition from DRAFT or PENDING_APPROVAL to APPROVED.
      // Admin can transition from DRAFT, PENDING_APPROVAL, or APPROVED to CONFIRMED.
      if (upperStatus === "CONFIRMED" || upperStatus === "APPROVED") {
        if (session.user.role === "PROJECT_MANAGER") {
          if (!["DRAFT", "PENDING_APPROVAL"].includes(currentStatus)) {
            return NextResponse.json(
              { error: "Forbidden - Manager can only approve Draft or Pending Approval orders" },
              { status: 400 }
            );
          }
          targetStatus = "APPROVED";
        } else if (session.user.role === "ADMIN" || session.user.role === "FINANCE") {
          if (!["DRAFT", "PENDING_APPROVAL", "APPROVED"].includes(currentStatus)) {
            return NextResponse.json(
              { error: "Forbidden - Admin/Finance can only approve Draft, Pending, or Manager-Approved orders" },
              { status: 400 }
            );
          }
          targetStatus = "CONFIRMED";
        }
      } else if (upperStatus === "CANCELLED" || upperStatus === "REJECTED") {
        targetStatus = "CANCELLED";
      }

      updateData.status = targetStatus;
      
      if (["CONFIRMED", "APPROVED"].includes(targetStatus)) {
        updateData.approvedById = session.user.id;
        updateData.approvedAt = new Date();
        updateData.approvalNote = note || `Approved status: ${targetStatus}`;
      } else if (targetStatus === "CANCELLED") {
        updateData.approvedById = session.user.id;
        updateData.approvedAt = new Date();
        updateData.approvalNote = note || `Cancelled/Rejected status: ${targetStatus}`;
      }
    }

    if (note !== undefined && !status) {
      // If only note is updated
      updateData.note = note;
    }

    const updatedPurchaseOrder = await prisma.purchaseOrder.update({
      where: { id },
      data: updateData,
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
          },
        },
        requestedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        approvedBy: {
          select: {
            id: true,
            name: true,
            email: true,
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

    // Determine the activity action code
    let actionType = "COMMENTED";
    if (status) {
      const upperStatus = status.toUpperCase();
      if (upperStatus === "CONFIRMED" || upperStatus === "APPROVED") {
        actionType = "APPROVED";
      } else if (upperStatus === "CANCELLED" || upperStatus === "REJECTED") {
        actionType = "REJECTED";
      } else {
        actionType = "TAGGED"; // general status update tag
      }
    }

    // Log the update in activity logs
    await prisma.purchaseOrderActivity.create({
      data: {
        purchaseOrderId: id,
        userId: session.user.id,
        action: actionType,
        comment: note || `Purchase order status updated to ${status || updatedPurchaseOrder.status}`,
        metadata: {
          status: status || updatedPurchaseOrder.status,
          updatedFields: Object.keys(updateData),
        },
      },
    });

    // Clear analytics cache
    const cache = (await import("@/lib/cache")).default;
    cache.clear();

    // Trigger cost sync if status is fully confirmed
    if (updatedPurchaseOrder.status === "CONFIRMED" && updatedPurchaseOrder.projectId) {
      await syncProjectFinancials(updatedPurchaseOrder.projectId);
    }

    await logAction({ user: session.user, action: "STATUS", entity: "PurchaseOrder", entityId: updatedPurchaseOrder.id, summary: `Set purchase order ${updatedPurchaseOrder.number} to ${updatedPurchaseOrder.status.replace("_", " ").toLowerCase()}` });
    return NextResponse.json(updatedPurchaseOrder);
  } catch (error) {
    console.error("Error updating purchase order:", error);
    return NextResponse.json(
      { error: "Failed to update purchase order", details: error.message },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/purchase-orders/[id]
 * Delete a draft purchase order
 */
export async function DELETE(req, { params }) {
  try {
    const { session, response: authResponse } = await authorize();
    if (authResponse) return authResponse;
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const purchaseOrder = await prisma.purchaseOrder.findUnique({
      where: { id },
    });

    if (!purchaseOrder) {
      return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    }

    // Only Draft purchase orders can be deleted
    if (purchaseOrder.status !== "DRAFT") {
      return NextResponse.json(
        { error: "Only draft purchase orders can be deleted" },
        { status: 400 }
      );
    }

    // Authorization: Admin, Finance, or the creator of the purchase order
    const isAuthorized =
      session.user.role === "ADMIN" ||
      session.user.role === "FINANCE" ||
      purchaseOrder.requestedById === session.user.id;

    if (!isAuthorized) {
      return NextResponse.json(
        { error: "Forbidden - Insufficient permissions to delete this purchase order" },
        { status: 403 }
      );
    }

    // Delete purchase order lines and PO itself (cascading deletes will handle lines and activities if set,
    // otherwise do it manually to be safe)
    await prisma.$transaction([
      prisma.purchaseOrderLine.deleteMany({
        where: { purchaseOrderId: id },
      }),
      prisma.purchaseOrderActivity.deleteMany({
        where: { purchaseOrderId: id },
      }),
      prisma.purchaseOrder.delete({
        where: { id },
      }),
    ]);

    // Clear analytics cache
    const cache = (await import("@/lib/cache")).default;
    cache.clear();

    await logAction({ user: session.user, action: "DELETE", entity: "PurchaseOrder", entityId: id, summary: `Deleted purchase order ${purchaseOrder.number}` });
    return NextResponse.json({ success: true, message: "Purchase order deleted successfully" });
  } catch (error) {
    console.error("Error deleting purchase order:", error);
    return NextResponse.json(
      { error: "Failed to delete purchase order", details: error.message },
      { status: 500 }
    );
  }
}
