import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { logAction } from "@/lib/audit";
import { productInput } from "@/lib/catalog";

/** PATCH /api/products/[id] */
export async function PATCH(req, { params }) {
  try {
    const { user, response } = await authorize({ resource: "products", action: "update" });
    if (response) return response;
    const { id } = await params;
    const { data, error } = productInput(await req.json(), { partial: true });
    if (error) return NextResponse.json({ error }, { status: 400 });

    const product = await prisma.product.update({ where: { id }, data });
    await logAction({ user, action: "UPDATE", entity: "Product", entityId: id, summary: `Updated product ${product.name}` });
    return NextResponse.json(product);
  } catch (error) {
    if (error?.code === "P2025") return NextResponse.json({ error: "Product not found" }, { status: 404 });
    if (error?.code === "P2002") return NextResponse.json({ error: "That SKU is already used" }, { status: 409 });
    console.error("Error updating product:", error);
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
  }
}

/**
 * DELETE /api/products/[id]
 * Existing order and invoice lines keep their description and price; they just
 * stop pointing at the product.
 */
export async function DELETE(req, { params }) {
  try {
    const { user, response } = await authorize({ resource: "products", action: "delete" });
    if (response) return response;
    const { id } = await params;
    const product = await prisma.product.delete({ where: { id } });
    await logAction({ user, action: "DELETE", entity: "Product", entityId: id, summary: `Deleted product ${product.name}` });
    return NextResponse.json({ message: "Product deleted" });
  } catch (error) {
    if (error?.code === "P2025") return NextResponse.json({ error: "Product not found" }, { status: 404 });
    console.error("Error deleting product:", error);
    return NextResponse.json({ error: "Failed to delete product" }, { status: 500 });
  }
}
