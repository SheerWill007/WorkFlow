import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { paidSoFar } from "@/lib/documents";
import { round2, toNumber } from "@/lib/project-metrics.mjs";

const DAY = 24 * 60 * 60 * 1000;

function monthKeys(count) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1);
    return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: d.toLocaleDateString("en-IN", { month: "short" }) };
  });
}

function summarise(docs, today) {
  let outstanding = 0;
  let overdue = 0;
  let overdueCount = 0;
  for (const d of docs) {
    const owed = round2(toNumber(d.total) - paidSoFar(d.payments));
    outstanding += owed;
    if (d.dueDate && new Date(d.dueDate) < today) {
      overdue += owed;
      overdueCount++;
    }
  }
  return { outstanding: round2(outstanding), count: docs.length, overdue: round2(overdue), overdueCount };
}

/**
 * GET /api/dashboard/finance
 * Money owed in and out, cash flow by month, approvals waiting, upcoming due dates
 * and profit per project.
 */
export async function GET() {
  try {
    const { response } = await authorize({ resource: "financials", action: "read" });
    if (response) return response;

    const today = new Date(new Date().toDateString());
    const months = monthKeys(6);
    const since = new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1);
    const docSelect = { id: true, number: true, total: true, dueDate: true, status: true, payments: { select: { amount: true } }, partner: { select: { name: true } } };

    const [invoices, bills, payments, pendingPOs, pendingExpenses, projects] = await Promise.all([
      prisma.customerInvoice.findMany({ where: { status: { in: ["SENT", "PARTIAL"] } }, select: docSelect }),
      prisma.vendorBill.findMany({ where: { status: { in: ["CONFIRMED", "PARTIAL"] } }, select: docSelect }),
      prisma.payment.findMany({ where: { date: { gte: since } }, select: { amount: true, date: true, invoiceId: true, vendorBillId: true } }),
      prisma.purchaseOrder.aggregate({ where: { status: "PENDING_APPROVAL" }, _sum: { total: true }, _count: true }),
      prisma.expense.aggregate({ where: { approved: false }, _sum: { amount: true }, _count: true }),
      prisma.project.findMany({
        where: { status: { not: "CANCELLED" } },
        select: { id: true, name: true, code: true, status: true, budget: true, totalRevenue: true, totalCost: true },
        orderBy: { totalRevenue: "desc" },
      }),
    ]);

    const cashflow = months.map((m) => ({ ...m, in: 0, out: 0 }));
    for (const p of payments) {
      const d = new Date(p.date);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const bucket = cashflow.find((c) => c.key === key);
      if (!bucket) continue;
      if (p.invoiceId) bucket.in += toNumber(p.amount);
      else bucket.out += toNumber(p.amount);
    }

    const soon = new Date(today.getTime() + 14 * DAY);
    const upcoming = (docs, kind) =>
      docs
        .filter((d) => d.dueDate && new Date(d.dueDate) <= soon)
        .map((d) => ({
          id: d.id,
          kind,
          number: d.number,
          partner: d.partner?.name ?? null,
          dueDate: d.dueDate,
          owed: round2(toNumber(d.total) - paidSoFar(d.payments)),
          overdue: new Date(d.dueDate) < today,
        }));

    return NextResponse.json({
      receivables: summarise(invoices, today),
      payables: summarise(bills, today),
      cashflow: cashflow.map((c) => ({ ...c, in: round2(c.in), out: round2(c.out) })),
      approvals: {
        purchaseOrders: { count: pendingPOs._count, total: round2(toNumber(pendingPOs._sum.total)) },
        expenses: { count: pendingExpenses._count, total: round2(toNumber(pendingExpenses._sum.amount)) },
      },
      upcoming: [...upcoming(invoices, "invoice"), ...upcoming(bills, "bill")].sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)).slice(0, 8),
      projects: projects.map((p) => {
        const revenue = toNumber(p.totalRevenue);
        const cost = toNumber(p.totalCost);
        return {
          id: p.id,
          name: p.name,
          code: p.code,
          status: p.status,
          budget: toNumber(p.budget),
          revenue,
          cost,
          profit: round2(revenue - cost),
          margin: revenue > 0 ? Math.round(((revenue - cost) / revenue) * 100) : null,
        };
      }),
    });
  } catch (error) {
    console.error("Finance dashboard error:", error);
    return NextResponse.json({ error: "Failed to load finance dashboard" }, { status: 500 });
  }
}
