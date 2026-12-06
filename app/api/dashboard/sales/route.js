import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { round2, toNumber } from "@/lib/project-metrics.mjs";

const STATUSES = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "CONFIRMED", "CANCELLED"];

/**
 * GET /api/dashboard/sales
 * Pipeline by status, orders waiting for approval, confirmed revenue by month,
 * invoiced vs collected, and top customers.
 */
export async function GET() {
  try {
    const { response } = await authorize({ resource: "salesOrders", action: "read" });
    if (response) return response;

    const now = new Date();
    const since = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [byStatus, waiting, confirmed, invoiced, collected, recent] = await Promise.all([
      prisma.salesOrder.groupBy({ by: ["status"], _sum: { total: true }, _count: true }),
      prisma.salesOrder.findMany({
        where: { status: { in: ["PENDING_APPROVAL", "APPROVED"] } },
        select: { id: true, number: true, total: true, status: true, requestedAt: true, partner: { select: { name: true } }, project: { select: { name: true } } },
        orderBy: { requestedAt: "asc" },
        take: 6,
      }),
      prisma.salesOrder.findMany({
        where: { status: { in: ["CONFIRMED", "DONE"] } },
        select: { total: true, date: true, approvedAt: true, partnerId: true, partner: { select: { name: true } } },
      }),
      prisma.customerInvoice.aggregate({ where: { status: { in: ["SENT", "PARTIAL", "PAID"] } }, _sum: { total: true } }),
      prisma.payment.aggregate({ where: { invoiceId: { not: null } }, _sum: { amount: true } }),
      prisma.salesOrder.findMany({
        select: { id: true, number: true, total: true, status: true, date: true, partner: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);

    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      return { key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString("en-IN", { month: "short" }), revenue: 0 };
    });
    const customers = new Map();
    for (const so of confirmed) {
      const when = new Date(so.approvedAt ?? so.date);
      if (when >= since) {
        const bucket = months.find((m) => m.key === `${when.getFullYear()}-${when.getMonth()}`);
        if (bucket) bucket.revenue += toNumber(so.total);
      }
      if (so.partnerId) {
        const c = customers.get(so.partnerId) ?? { name: so.partner?.name ?? "Unknown", revenue: 0, orders: 0 };
        c.revenue += toNumber(so.total);
        c.orders += 1;
        customers.set(so.partnerId, c);
      }
    }

    const invoicedTotal = round2(toNumber(invoiced._sum.total));
    const collectedTotal = round2(toNumber(collected._sum.amount));

    return NextResponse.json({
      pipeline: STATUSES.map((status) => {
        const row = byStatus.find((r) => r.status === status);
        return { status, count: row?._count ?? 0, total: round2(toNumber(row?._sum.total)) };
      }),
      waiting,
      monthly: months.map(({ label, revenue }) => ({ label, revenue: round2(revenue) })),
      billing: { invoiced: invoicedTotal, collected: collectedTotal, outstanding: round2(invoicedTotal - collectedTotal) },
      topCustomers: [...customers.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5).map((c) => ({ ...c, revenue: round2(c.revenue) })),
      recent,
    });
  } catch (error) {
    console.error("Sales dashboard error:", error);
    return NextResponse.json({ error: "Failed to load sales dashboard" }, { status: 500 });
  }
}
