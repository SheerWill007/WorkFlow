import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { logAction } from "@/lib/audit";
import { partnerInput } from "@/lib/catalog";

/** GET /api/partners/[id]: the partner with its latest documents. */
export async function GET(req, { params }) {
  const { response } = await authorize({ resource: "partners", action: "read" });
  if (response) return response;
  const { id } = await params;
  const recent = { orderBy: { date: "desc" }, take: 10, select: { id: true, number: true, status: true, total: true, date: true } };
  const partner = await prisma.partner.findUnique({
    where: { id },
    include: { salesOrders: recent, purchaseOrders: recent, customerInvoices: recent, vendorBills: recent },
  });
  if (!partner) return NextResponse.json({ error: "Partner not found" }, { status: 404 });
  return NextResponse.json(partner);
}

/** PATCH /api/partners/[id] */
export async function PATCH(req, { params }) {
  try {
    const { user, response } = await authorize({ resource: "partners", action: "update" });
    if (response) return response;
    const { id } = await params;
    const { data, error } = partnerInput(await req.json(), { partial: true });
    if (error) return NextResponse.json({ error }, { status: 400 });

    const partner = await prisma.partner.update({ where: { id }, data });
    await logAction({ user, action: "UPDATE", entity: "Partner", entityId: id, summary: `Updated ${partner.name}` });
    return NextResponse.json(partner);
  } catch (error) {
    if (error?.code === "P2025") return NextResponse.json({ error: "Partner not found" }, { status: 404 });
    console.error("Error updating partner:", error);
    return NextResponse.json({ error: "Failed to update partner" }, { status: 500 });
  }
}

/** DELETE /api/partners/[id]: only partners with no orders, invoices or bills. */
export async function DELETE(req, { params }) {
  const { user, response } = await authorize({ resource: "partners", action: "delete" });
  if (response) return response;
  const { id } = await params;
  const partner = await prisma.partner.findUnique({
    where: { id },
    include: { _count: { select: { salesOrders: true, purchaseOrders: true, customerInvoices: true, vendorBills: true, payments: true } } },
  });
  if (!partner) return NextResponse.json({ error: "Partner not found" }, { status: 404 });
  const linked = Object.values(partner._count).reduce((a, b) => a + b, 0);
  if (linked > 0) {
    return NextResponse.json(
      { error: `${partner.name} has ${linked} linked document(s) and can't be deleted.` },
      { status: 409 }
    );
  }
  await prisma.partner.delete({ where: { id } });
  await logAction({ user, action: "DELETE", entity: "Partner", entityId: id, summary: `Deleted ${partner.name}` });
  return NextResponse.json({ message: "Partner deleted" });
}
