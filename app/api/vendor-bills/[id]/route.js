import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { priceLines } from "@/lib/documents";
import { syncProjectFinancials } from "@/lib/financials";
import { logAction, inr } from "@/lib/audit";

const DETAIL_INCLUDE = {
  partner: true,
  project: { select: { id: true, name: true, code: true } },
  purchaseOrder: { select: { id: true, number: true, total: true, status: true } },
  lines: { include: { product: { select: { id: true, name: true, sku: true } } } },
  payments: { orderBy: { date: "asc" } },
};

async function load(id) {
  return prisma.vendorBill.findUnique({ where: { id }, include: DETAIL_INCLUDE });
}

/** GET /api/vendor-bills/[id] */
export async function GET(req, { params }) {
  const { response } = await authorize({ resource: "vendorBills", action: "read" });
  if (response) return response;
  const { id } = await params;
  const bill = await load(id);
  if (!bill) return NextResponse.json({ error: "Vendor bill not found" }, { status: 404 });
  return NextResponse.json(bill);
}

/**
 * PATCH /api/vendor-bills/[id]
 *   { action: "confirm" }  Draft → Confirmed (counts as project cost)
 *   { action: "cancel" }   cancel an unpaid bill
 *   { partnerId, projectId, purchaseOrderId, date, dueDate, lines }  edit while it's a draft
 */
export async function PATCH(req, { params }) {
  try {
    const { user, response } = await authorize({ resource: "vendorBills", action: "update" });
    if (response) return response;
    const { id } = await params;
    const bill = await load(id);
    if (!bill) return NextResponse.json({ error: "Vendor bill not found" }, { status: 404 });
    const body = await req.json();

    if (body.action === "confirm") {
      if (bill.status !== "DRAFT") return NextResponse.json({ error: "Only draft bills can be confirmed" }, { status: 400 });
      const updated = await prisma.vendorBill.update({ where: { id }, data: { status: "CONFIRMED" }, include: DETAIL_INCLUDE });
      await syncProjectFinancials(updated.projectId);
      await logAction({ user, action: "STATUS", entity: "VendorBill", entityId: id, summary: `Confirmed vendor bill ${updated.number} (${inr(updated.total)})` });
      return NextResponse.json(updated);
    }

    if (body.action === "cancel") {
      if (bill.payments.length > 0) {
        return NextResponse.json({ error: "Bills with payments can't be cancelled. Remove the payments first." }, { status: 400 });
      }
      if (!["DRAFT", "CONFIRMED"].includes(bill.status)) {
        return NextResponse.json({ error: "This bill can't be cancelled" }, { status: 400 });
      }
      const updated = await prisma.vendorBill.update({ where: { id }, data: { status: "CANCELLED" }, include: DETAIL_INCLUDE });
      await syncProjectFinancials(updated.projectId);
      await logAction({ user, action: "STATUS", entity: "VendorBill", entityId: id, summary: `Cancelled vendor bill ${updated.number}` });
      return NextResponse.json(updated);
    }

    if (bill.status !== "DRAFT") {
      return NextResponse.json({ error: "Only draft bills can be edited" }, { status: 400 });
    }
    const data = {};
    if (body.partnerId !== undefined) data.partnerId = body.partnerId;
    if (body.projectId !== undefined) data.projectId = body.projectId || null;
    if (body.purchaseOrderId !== undefined) data.purchaseOrderId = body.purchaseOrderId || null;
    if (body.date !== undefined) data.date = new Date(body.date);
    if (body.dueDate !== undefined) data.dueDate = body.dueDate ? new Date(body.dueDate) : null;

    const updated = await prisma.$transaction(async (tx) => {
      if (Array.isArray(body.lines)) {
        const priced = priceLines(body.lines);
        if (priced.lines.length === 0) throw Object.assign(new Error("Add at least one line"), { status: 400 });
        await tx.vendorBillLine.deleteMany({ where: { vendorBillId: id } });
        Object.assign(data, {
          subtotal: priced.subtotal,
          taxTotal: priced.taxTotal,
          total: priced.total,
          lines: { create: priced.lines },
        });
      }
      return tx.vendorBill.update({ where: { id }, data, include: DETAIL_INCLUDE });
    });
    await logAction({ user, action: "UPDATE", entity: "VendorBill", entityId: id, summary: `Edited vendor bill ${updated.number} (${inr(updated.total)})` });
    return NextResponse.json(updated);
  } catch (error) {
    if (error.status === 400) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Error updating vendor bill:", error);
    return NextResponse.json({ error: "Failed to update vendor bill" }, { status: 500 });
  }
}

/** DELETE /api/vendor-bills/[id]: drafts and cancelled bills without payments. */
export async function DELETE(req, { params }) {
  const { user, response } = await authorize({ resource: "vendorBills", action: "delete" });
  if (response) return response;
  const { id } = await params;
  const bill = await load(id);
  if (!bill) return NextResponse.json({ error: "Vendor bill not found" }, { status: 404 });
  if (!["DRAFT", "CANCELLED"].includes(bill.status) || bill.payments.length > 0) {
    return NextResponse.json({ error: "Only unpaid draft or cancelled bills can be deleted" }, { status: 400 });
  }
  await prisma.vendorBill.delete({ where: { id } });
  await syncProjectFinancials(bill.projectId);
  await logAction({ user, action: "DELETE", entity: "VendorBill", entityId: id, summary: `Deleted vendor bill ${bill.number}` });
  return NextResponse.json({ message: "Vendor bill deleted" });
}
