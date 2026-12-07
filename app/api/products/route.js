import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { logAction } from "@/lib/audit";
import { productInput } from "@/lib/catalog";

/** GET /api/products: the product and service catalogue. ?q=search */
export async function GET(req) {
  try {
    const { response } = await authorize({ resource: "products", action: "read" });
    if (response) return response;

    const q = new URL(req.url).searchParams.get("q")?.trim();
    const products = await prisma.product.findMany({
      where: q
        ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] }
        : undefined,
      select: {
        id: true,
        name: true,
        sku: true,
        description: true,
        unit: true,
        salesPrice: true,
        costPrice: true,
        taxPercent: true,
      },
      orderBy: { name: "asc" },
    });
    return NextResponse.json(products);
  } catch (error) {
    console.error("Error fetching products:", error);
    return NextResponse.json({ error: "Failed to fetch products" }, { status: 500 });
  }
}

/** POST /api/products */
export async function POST(req) {
  try {
    const { user, response } = await authorize({ resource: "products", action: "create" });
    if (response) return response;
    const { data, error } = productInput(await req.json());
    if (error) return NextResponse.json({ error }, { status: 400 });

    const product = await prisma.product.create({ data });
    await logAction({ user, action: "CREATE", entity: "Product", entityId: product.id, summary: `Added product ${product.name}` });
    return NextResponse.json(product, { status: 201 });
  } catch (error) {
    if (error?.code === "P2002") return NextResponse.json({ error: "That SKU is already used" }, { status: 409 });
    console.error("Error creating product:", error);
    return NextResponse.json({ error: "Failed to create product" }, { status: 500 });
  }
}
