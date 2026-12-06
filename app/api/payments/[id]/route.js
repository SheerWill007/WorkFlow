import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { statusAfterPayments } from "@/lib/documents";
import { logAction, inr } from "@/lib/audit";

/** DELETE /api/payments/[id]: undo a payment recorded by mistake. */
export async function DELETE(req, { params }) {
  try {
    const { user, response } = await authorize({ resource: "payments", action: "delete" });
    if (response) return response;
    const { id } = await params;

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id } });
      if (!payment) throw Object.assign(new Error("Payment not found"), { status: 404 });
      await tx.payment.delete({ where: { id } });

      if (payment.invoiceId) {
        const doc = await tx.customerInvoice.findUnique({ where: { id: payment.invoiceId }, include: { payments: true } });
        const status = statusAfterPayments(doc.total, doc.payments, "SENT");
        await tx.customerInvoice.update({ where: { id: doc.id }, data: { status } });
        return { payment, number: doc.number, entity: "CustomerInvoice", entityId: doc.id, status };
      }
      const doc = await tx.vendorBill.findUnique({ where: { id: payment.vendorBillId }, include: { payments: true } });
      const status = statusAfterPayments(doc.total, doc.payments, "CONFIRMED");
      await tx.vendorBill.update({ where: { id: doc.id }, data: { status } });
      return { payment, number: doc.number, entity: "VendorBill", entityId: doc.id, status };
    });

    await logAction({
      user,
      action: "DELETE",
      entity: result.entity,
      entityId: result.entityId,
      summary: `Removed a ${inr(result.payment.amount)} payment from ${result.number}`,
    });
    return NextResponse.json({ message: "Payment removed", status: result.status });
  } catch (error) {
    if (error.status) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Error removing payment:", error);
    return NextResponse.json({ error: "Failed to remove payment" }, { status: 500 });
  }
}
