import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { hasPermission } from "@/lib/permissions.mjs";
import { paidSoFar, statusAfterPayments } from "@/lib/documents";
import { round2, toNumber } from "@/lib/project-metrics.mjs";
import { logAction, inr } from "@/lib/audit";

/**
 * GET /api/payments
 * Filters: ?invoiceId=  ?vendorBillId=  ?direction=in|out
 */
export async function GET(req) {
  try {
    const { response } = await authorize({ resource: "payments", action: "read" });
    if (response) return response;

    const { searchParams } = new URL(req.url);
    const where = {};
    if (searchParams.get("invoiceId")) where.invoiceId = searchParams.get("invoiceId");
    if (searchParams.get("vendorBillId")) where.vendorBillId = searchParams.get("vendorBillId");
    if (searchParams.get("direction") === "in") where.invoiceId = { not: null };
    if (searchParams.get("direction") === "out") where.vendorBillId = { not: null };

    const payments = await prisma.payment.findMany({
      where,
      include: {
        partner: { select: { id: true, name: true } },
        invoice: { select: { id: true, number: true } },
        vendorBill: { select: { id: true, number: true } },
      },
      orderBy: { date: "desc" },
    });
    return NextResponse.json(payments);
  } catch (error) {
    console.error("Error fetching payments:", error);
    return NextResponse.json({ error: "Failed to fetch payments" }, { status: 500 });
  }
}

/**
 * POST /api/payments
 * Body: { invoiceId | vendorBillId, amount, date?, method?, reference? }
 * Customer payments need invoices:update, vendor payments need vendorBills:update.
 */
export async function POST(req) {
  try {
    const { user, response } = await authorize({ resource: "payments", action: "create" });
    if (response) return response;

    const body = await req.json();
    const { invoiceId, vendorBillId } = body;
    if (Boolean(invoiceId) === Boolean(vendorBillId)) {
      return NextResponse.json({ error: "Pay either one invoice or one vendor bill" }, { status: 400 });
    }

    const isInvoice = Boolean(invoiceId);
    if (!hasPermission(user.role, isInvoice ? "invoices" : "vendorBills", "update")) {
      return NextResponse.json({ error: "Forbidden - Insufficient permissions" }, { status: 403 });
    }

    const amount = round2(toNumber(body.amount));
    if (!(amount > 0)) return NextResponse.json({ error: "Enter an amount above zero" }, { status: 400 });

    const result = await prisma.$transaction(async (tx) => {
      const doc = isInvoice
        ? await tx.customerInvoice.findUnique({ where: { id: invoiceId }, include: { payments: true } })
        : await tx.vendorBill.findUnique({ where: { id: vendorBillId }, include: { payments: true } });
      if (!doc) throw Object.assign(new Error(isInvoice ? "Invoice not found" : "Vendor bill not found"), { status: 404 });

      const payable = isInvoice ? ["SENT", "PARTIAL"] : ["CONFIRMED", "PARTIAL"];
      if (!payable.includes(doc.status)) {
        throw Object.assign(
          new Error(isInvoice ? "Send the invoice before recording payments" : "Confirm the bill before recording payments"),
          { status: 400 }
        );
      }

      const owed = round2(toNumber(doc.total) - paidSoFar(doc.payments));
      if (amount > owed + 0.005) {
        throw Object.assign(new Error(`That's more than the ${inr(owed)} still owed`), { status: 400 });
      }

      const payment = await tx.payment.create({
        data: {
          invoiceId: invoiceId || null,
          vendorBillId: vendorBillId || null,
          partnerId: doc.partnerId,
          amount,
          date: body.date ? new Date(body.date) : new Date(),
          method: body.method ? String(body.method).slice(0, 40) : null,
          reference: body.reference ? String(body.reference).slice(0, 100) : null,
        },
      });

      const status = statusAfterPayments(doc.total, [...doc.payments, payment], isInvoice ? "SENT" : "CONFIRMED");
      if (isInvoice) await tx.customerInvoice.update({ where: { id: doc.id }, data: { status } });
      else await tx.vendorBill.update({ where: { id: doc.id }, data: { status } });

      return { payment, status, number: doc.number, owed: round2(owed - amount) };
    });

    await logAction({
      user,
      action: "PAYMENT",
      entity: isInvoice ? "CustomerInvoice" : "VendorBill",
      entityId: invoiceId || vendorBillId,
      summary: `${isInvoice ? "Received" : "Paid"} ${inr(amount)} on ${result.number}${result.status === "PAID" ? " (now paid in full)" : ""}`,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error.status) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Error recording payment:", error);
    return NextResponse.json({ error: "Failed to record payment" }, { status: 500 });
  }
}
