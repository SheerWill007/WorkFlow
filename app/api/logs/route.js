import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";

const PAGE_SIZE = 50;

/**
 * GET /api/logs
 * The audit log: who changed what, newest first. Admins only.
 * Filters: ?entity=Project  ?action=DELETE  ?userId=  ?q=text  ?cursor=<id of last row>
 */
export async function GET(req) {
  try {
    const { response } = await authorize({ roles: ["ADMIN"] });
    if (response) return response;

    const { searchParams } = new URL(req.url);
    const where = {};
    if (searchParams.get("entity")) where.entity = searchParams.get("entity");
    if (searchParams.get("action")) where.action = searchParams.get("action");
    if (searchParams.get("userId")) where.userId = searchParams.get("userId");
    const q = searchParams.get("q")?.trim();
    if (q) where.summary = { contains: q, mode: "insensitive" };
    const cursor = searchParams.get("cursor");

    const [rows, entities, actions] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { user: { select: { id: true, name: true, email: true, role: true } } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: PAGE_SIZE + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      }),
      prisma.auditLog.findMany({ distinct: ["entity"], select: { entity: true }, orderBy: { entity: "asc" } }),
      prisma.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
    ]);

    const hasMore = rows.length > PAGE_SIZE;
    const logs = hasMore ? rows.slice(0, PAGE_SIZE) : rows;
    return NextResponse.json({
      logs,
      nextCursor: hasMore ? logs[logs.length - 1].id : null,
      entities: entities.map((e) => e.entity),
      actions: actions.map((a) => a.action),
    });
  } catch (error) {
    console.error("Error fetching audit log:", error);
    return NextResponse.json({ error: "Failed to load the audit log" }, { status: 500 });
  }
}
