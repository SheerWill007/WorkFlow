import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { priceLines, withUniqueNumber } from "@/lib/documents";
import { syncProjectFinancials } from "@/lib/financials";
import { logAction, inr } from "@/lib/audit";

const LIST_INCLUDE = {
  partner: { select: { id: true, name: true } },
  project: { select: { id: true, name: true, code: true } },
  purchaseOrder: { select: { id: true, number: true } },
  payments: { select: { id: true, amount: true, date: true } },
  _count: { select: { lines: true } },
};

/**
 * GET /api/vendor-bills
 * Filters: ?status=DRAFT,CONFIRMED  ?projectId=  ?partnerId=  ?purchaseOrderId=
 */
export async function GET(req) {
  try {
    const { response } = await authorize({ resource: "vendorBills", action: "read" });
    if (response) return response;

    const { searchParams } = new URL(req.url);
    const where = {};
    const status = searchParams.get("status");
    if (status) where.status = { in: status.split(",").map((s) => s.trim().toUpperCase()) };
    for (const key of ["projectId", "partnerId", "purchaseOrderId"]) {
      const value = searchParams.get(key);
      if (value) where[key] = value;
    }

    const bills = await prisma.vendorBill.findMany({
      where,
      include: LIST_INCLUDE,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });
    return NextResponse.json(bills);
  } catch (error) {
    console.error("Error fetching vendor bills:", error);
    return NextResponse.json({ error: "Failed to fetch vendor bills" }, { status: 500 });
  }
}

/**
 * POST /api/vendor-bills
 * Body: { partnerId, projectId?, purchaseOrderId?, number?, date?, dueDate?, confirm?, lines[] }
 * With a purchase order and no lines, the order's lines are copied.
 */
export async function POST(req) {
  try {
    const { user, response } = await authorize({ resource: "vendorBills", action: "create" });
    if (response) return response;

    const body = await req.json();
    let { partnerId, projectId, lines } = body;
    const { purchaseOrderId, number, date, dueDate, confirm } = body;

    if (purchaseOrderId) {
      const po = await prisma.purchaseOrder.findUnique({ where: { id: purchaseOrderId }, include: { lines: true } });
      if (!po) return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
      partnerId = partnerId || po.partnerId;
      projectId = projectId || po.projectId;
      if (!Array.isArray(lines) || lines.length === 0) {
        lines = po.lines.map((l) => ({
          productId: l.productId,
          description: l.description,
          quantity: l.quantity,
          unit: l.unit,
          unitPrice: l.unitPrice,
          taxPercent: l.taxPercent,
        }));
      }
    }

    if (!partnerId) return NextResponse.json({ error: "Choose a vendor" }, { status: 400 });
    const vendor = await prisma.partner.findUnique({ where: { id: partnerId } });
    if (!vendor || vendor.type === "CUSTOMER") {
      return NextResponse.json({ error: "Choose a vendor" }, { status: 400 });
    }

    const priced = priceLines(lines);
    if (priced.lines.length === 0) return NextResponse.json({ error: "Add at least one line" }, { status: 400 });

    const bill = await withUniqueNumber("BILL", number, (billNumber) =>
      prisma.vendorBill.create({
        data: {
          number: billNumber,
          partnerId,
          projectId: projectId || null,
          purchaseOrderId: purchaseOrderId || null,
          date: date ? new Date(date) : new Date(),
          dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
          status: confirm ? "CONFIRMED" : "DRAFT",
          subtotal: priced.subtotal,
          taxTotal: priced.taxTotal,
          total: priced.total,
          lines: { create: priced.lines },
        },
        include: LIST_INCLUDE,
      })
    );

    if (bill.status === "CONFIRMED") await syncProjectFinancials(bill.projectId);
    await logAction({
      user,
      action: "CREATE",
      entity: "VendorBill",
      entityId: bill.id,
      summary: `Recorded vendor bill ${bill.number} from ${vendor.name} (${inr(bill.total)})`,
    });
    return NextResponse.json(bill, { status: 201 });
  } catch (error) {
    if (error?.code === "P2002") return NextResponse.json({ error: "That bill number is already used" }, { status: 409 });
    console.error("Error creating vendor bill:", error);
    return NextResponse.json({ error: "Failed to create vendor bill" }, { status: 500 });
  }
}
