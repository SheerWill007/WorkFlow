import { NextResponse, after } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { priceLines, withUniqueNumber } from "@/lib/documents";
import { sendInvoiceEmail } from "@/lib/email";
import { logAction, inr } from "@/lib/audit";

const LIST_INCLUDE = {
  partner: { select: { id: true, name: true, email: true, phone: true } },
  project: { select: { id: true, name: true, code: true } },
  salesOrder: { select: { id: true, number: true, total: true } },
  payments: { select: { id: true, amount: true, date: true } },
  _count: { select: { lines: true, payments: true } },
};

/**
 * GET /api/invoices
 * Customer invoices. Filters: ?status=DRAFT,SENT  ?projectId=  ?partnerId=  ?salesOrderId=
 */
export async function GET(req) {
  try {
    const { response } = await authorize({ resource: "invoices", action: "read" });
    if (response) return response;

    const { searchParams } = new URL(req.url);
    const where = {};
    const status = searchParams.get("status");
    if (status) where.status = { in: status.split(",").map((s) => s.trim().toUpperCase()) };
    for (const key of ["projectId", "partnerId", "salesOrderId"]) {
      const value = searchParams.get(key);
      if (value) where[key] = value;
    }

    const invoices = await prisma.customerInvoice.findMany({
      where,
      include: LIST_INCLUDE,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });
    return NextResponse.json(invoices);
  } catch (error) {
    console.error("Error fetching invoices:", error);
    return NextResponse.json({ error: "Failed to fetch invoices" }, { status: 500 });
  }
}

/**
 * POST /api/invoices
 * Create a customer invoice. Totals are always calculated here.
 *
 * Body: { partnerId, projectId?, salesOrderId?, number?, date?, dueDate?, lines[], sendEmail? }
 * or    { fromSalesOrderId } to invoice everything on a sales order.
 */
export async function POST(req) {
  try {
    const { user, response } = await authorize({ resource: "invoices", action: "create" });
    if (response) return response;

    const body = await req.json();
    let { partnerId, projectId, salesOrderId, lines } = body;
    const { number, date, dueDate, sendEmail, customerEmail, customerName } = body;

    // Invoice a whole sales order in one click.
    if (body.fromSalesOrderId) {
      const so = await prisma.salesOrder.findUnique({
        where: { id: body.fromSalesOrderId },
        include: { lines: true },
      });
      if (!so) return NextResponse.json({ error: "Sales order not found" }, { status: 404 });
      if (!["CONFIRMED", "APPROVED", "DONE"].includes(so.status)) {
        return NextResponse.json({ error: "Only approved or confirmed sales orders can be invoiced" }, { status: 400 });
      }
      partnerId = so.partnerId;
      projectId = so.projectId;
      salesOrderId = so.id;
      lines = so.lines.map((l) => ({
        productId: l.productId,
        description: l.description,
        quantity: l.quantity,
        unit: l.unit,
        unitPrice: l.unitPrice,
        taxPercent: l.taxPercent,
      }));
    }

    if (!partnerId) {
      return NextResponse.json({ error: "Choose a customer" }, { status: 400 });
    }
    const partner = await prisma.partner.findUnique({ where: { id: partnerId } });
    if (!partner || partner.type === "VENDOR") {
      return NextResponse.json({ error: "Choose a customer" }, { status: 400 });
    }

    const priced = priceLines(lines);
    if (priced.lines.length === 0) {
      return NextResponse.json({ error: "Add at least one line" }, { status: 400 });
    }

    const willSend = Boolean(sendEmail);
    const invoice = await withUniqueNumber("INV", number, (invoiceNumber) =>
      prisma.customerInvoice.create({
        data: {
          number: invoiceNumber,
          partnerId,
          projectId: projectId || null,
          salesOrderId: salesOrderId || null,
          date: date ? new Date(date) : new Date(),
          dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
          status: willSend ? "SENT" : "DRAFT",
          subtotal: priced.subtotal,
          taxTotal: priced.taxTotal,
          total: priced.total,
          lines: { create: priced.lines },
        },
        include: { partner: true, project: true, salesOrder: true, lines: { include: { product: true } } },
      })
    );

    await logAction({
      user,
      action: "CREATE",
      entity: "CustomerInvoice",
      entityId: invoice.id,
      summary: `Created invoice ${invoice.number} for ${partner.name} (${inr(invoice.total)})`,
    });

    const recipient = customerEmail || partner.email;
    if (willSend && recipient) {
      after(() =>
        sendInvoiceEmail({
          customerName: customerName || partner.contactName || partner.name,
          customerEmail: recipient,
          invoiceNumber: invoice.number,
          invoiceDate: invoice.date,
          dueDate: invoice.dueDate,
          lines: invoice.lines,
          subtotal: invoice.subtotal,
          taxTotal: invoice.taxTotal,
          total: invoice.total,
        })
      );
    }

    return NextResponse.json(invoice, { status: 201 });
  } catch (error) {
    console.error("Error creating invoice:", error);
    return NextResponse.json({ error: "Failed to create invoice" }, { status: 500 });
  }
}
