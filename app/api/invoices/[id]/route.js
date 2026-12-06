import { NextResponse, after } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { priceLines } from "@/lib/documents";
import { sendInvoiceEmail } from "@/lib/email";
import { logAction, inr } from "@/lib/audit";

const DETAIL_INCLUDE = {
  partner: true,
  project: { select: { id: true, name: true, code: true } },
  salesOrder: { select: { id: true, number: true, total: true, status: true } },
  lines: { include: { product: { select: { id: true, name: true, sku: true } } } },
  payments: { orderBy: { date: "asc" } },
};

async function load(id) {
  return prisma.customerInvoice.findUnique({ where: { id }, include: DETAIL_INCLUDE });
}

/** GET /api/invoices/[id] */
export async function GET(req, { params }) {
  const { response } = await authorize({ resource: "invoices", action: "read" });
  if (response) return response;
  const { id } = await params;
  const invoice = await load(id);
  if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  return NextResponse.json(invoice);
}

/**
 * PATCH /api/invoices/[id]
 *   { action: "send" }    Draft → Sent, and email the customer
 *   { action: "cancel" }  cancel an unpaid invoice
 *   { partnerId, projectId, date, dueDate, lines }  edit while it's a draft
 */
export async function PATCH(req, { params }) {
  try {
    const { user, response } = await authorize({ resource: "invoices", action: "update" });
    if (response) return response;
    const { id } = await params;
    const invoice = await load(id);
    if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

    const body = await req.json();

    if (body.action === "send") {
      if (invoice.status !== "DRAFT") {
        return NextResponse.json({ error: "Only draft invoices can be sent" }, { status: 400 });
      }
      const updated = await prisma.customerInvoice.update({
        where: { id },
        data: { status: "SENT", date: invoice.date ?? new Date() },
        include: DETAIL_INCLUDE,
      });
      const recipient = body.email || invoice.partner?.email;
      if (recipient) {
        after(() =>
          sendInvoiceEmail({
            customerName: invoice.partner?.contactName || invoice.partner?.name,
            customerEmail: recipient,
            invoiceNumber: updated.number,
            invoiceDate: updated.date,
            dueDate: updated.dueDate,
            lines: updated.lines,
            subtotal: updated.subtotal,
            taxTotal: updated.taxTotal,
            total: updated.total,
          })
        );
      }
      await logAction({ user, action: "STATUS", entity: "CustomerInvoice", entityId: id, summary: `Sent invoice ${updated.number}${recipient ? ` to ${recipient}` : ""}` });
      return NextResponse.json({ ...updated, emailedTo: recipient ?? null });
    }

    if (body.action === "cancel") {
      if (invoice.payments.length > 0) {
        return NextResponse.json({ error: "Invoices with payments can't be cancelled. Remove the payments first." }, { status: 400 });
      }
      if (!["DRAFT", "SENT"].includes(invoice.status)) {
        return NextResponse.json({ error: "This invoice can't be cancelled" }, { status: 400 });
      }
      const updated = await prisma.customerInvoice.update({ where: { id }, data: { status: "CANCELLED" }, include: DETAIL_INCLUDE });
      await logAction({ user, action: "STATUS", entity: "CustomerInvoice", entityId: id, summary: `Cancelled invoice ${updated.number}` });
      return NextResponse.json(updated);
    }

    // Plain edits: drafts only.
    if (invoice.status !== "DRAFT") {
      return NextResponse.json({ error: "Only draft invoices can be edited" }, { status: 400 });
    }
    const data = {};
    if (body.partnerId !== undefined) data.partnerId = body.partnerId;
    if (body.projectId !== undefined) data.projectId = body.projectId || null;
    if (body.date !== undefined) data.date = new Date(body.date);
    if (body.dueDate !== undefined) data.dueDate = body.dueDate ? new Date(body.dueDate) : null;

    const updated = await prisma.$transaction(async (tx) => {
      if (Array.isArray(body.lines)) {
        const priced = priceLines(body.lines);
        if (priced.lines.length === 0) throw Object.assign(new Error("Add at least one line"), { status: 400 });
        await tx.invoiceLine.deleteMany({ where: { invoiceId: id } });
        Object.assign(data, {
          subtotal: priced.subtotal,
          taxTotal: priced.taxTotal,
          total: priced.total,
          lines: { create: priced.lines },
        });
      }
      return tx.customerInvoice.update({ where: { id }, data, include: DETAIL_INCLUDE });
    });
    await logAction({ user, action: "UPDATE", entity: "CustomerInvoice", entityId: id, summary: `Edited invoice ${updated.number} (${inr(updated.total)})` });
    return NextResponse.json(updated);
  } catch (error) {
    if (error.status === 400) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Error updating invoice:", error);
    return NextResponse.json({ error: "Failed to update invoice" }, { status: 500 });
  }
}

/** DELETE /api/invoices/[id]: drafts and cancelled invoices without payments. */
export async function DELETE(req, { params }) {
  const { user, response } = await authorize({ resource: "invoices", action: "delete" });
  if (response) return response;
  const { id } = await params;
  const invoice = await load(id);
  if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  if (!["DRAFT", "CANCELLED"].includes(invoice.status) || invoice.payments.length > 0) {
    return NextResponse.json({ error: "Only unpaid draft or cancelled invoices can be deleted" }, { status: 400 });
  }
  await prisma.customerInvoice.delete({ where: { id } });
  await logAction({ user, action: "DELETE", entity: "CustomerInvoice", entityId: id, summary: `Deleted invoice ${invoice.number}` });
  return NextResponse.json({ message: "Invoice deleted" });
}
