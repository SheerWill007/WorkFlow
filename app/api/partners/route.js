import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { logAction } from "@/lib/audit";
import { partnerInput } from "@/lib/catalog";

/**
 * GET /api/partners
 * Customers and vendors. ?type=CUSTOMER|VENDOR (each includes BOTH) ?q=search
 */
export async function GET(req) {
  try {
    const { response } = await authorize({ resource: "partners", action: "read" });
    if (response) return response;

    const { searchParams } = new URL(req.url);
    const where = {};
    const type = searchParams.get("type");
    if (type && type !== "all") {
      const wanted = type.toUpperCase();
      // A partner of type BOTH is a customer and a vendor.
      where.type = wanted === "BOTH" ? "BOTH" : { in: [wanted, "BOTH"] };
    }
    const q = searchParams.get("q")?.trim();
    if (q) {
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { contactName: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
      ];
    }

    const partners = await prisma.partner.findMany({
      where,
      include: {
        _count: { select: { salesOrders: true, purchaseOrders: true, customerInvoices: true, vendorBills: true } },
      },
      orderBy: { name: "asc" },
    });
    return NextResponse.json(partners);
  } catch (error) {
    console.error("Error fetching partners:", error);
    return NextResponse.json({ error: "Failed to fetch partners" }, { status: 500 });
  }
}

/** POST /api/partners */
export async function POST(req) {
  try {
    const { user, response } = await authorize({ resource: "partners", action: "create" });
    if (response) return response;

    const { data, error } = partnerInput(await req.json());
    if (error) return NextResponse.json({ error }, { status: 400 });

    const partner = await prisma.partner.create({ data: { type: "CUSTOMER", ...data } });
    await logAction({
      user,
      action: "CREATE",
      entity: "Partner",
      entityId: partner.id,
      summary: `Added ${partner.type.toLowerCase()} ${partner.name}`,
    });
    return NextResponse.json(partner, { status: 201 });
  } catch (error) {
    console.error("Error creating partner:", error);
    return NextResponse.json({ error: "Failed to create partner" }, { status: 500 });
  }
}
