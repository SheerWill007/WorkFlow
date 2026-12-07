import prisma from "./prisma";
import { computeDocumentTotals, paymentStatus, round2, toNumber } from "./project-metrics.mjs";

/**
 * Shared helpers for money documents: sales orders, purchase orders,
 * customer invoices and vendor bills.
 */

const MODELS = {
  SO: () => prisma.salesOrder,
  PO: () => prisma.purchaseOrder,
  INV: () => prisma.customerInvoice,
  BILL: () => prisma.vendorBill,
};

/**
 * Next free document number for this year, e.g. INV-2026-004.
 * Numbers are unique in the database, so a rare clash just fails the insert;
 * callers retry with withUniqueNumber().
 */
export async function nextDocumentNumber(prefix) {
  const model = MODELS[prefix]();
  const year = new Date().getFullYear();
  const base = `${prefix}-${year}-`;
  const latest = await model.findMany({
    where: { number: { startsWith: base } },
    select: { number: true },
    orderBy: { number: "desc" },
    take: 1,
  });
  const last = latest[0] ? parseInt(latest[0].number.slice(base.length), 10) || 0 : 0;
  return `${base}${String(last + 1).padStart(3, "0")}`;
}

/** Run `create(number)` with a fresh number, retrying once if two people raced for it. */
export async function withUniqueNumber(prefix, requested, create) {
  const number = requested?.trim() || (await nextDocumentNumber(prefix));
  try {
    return await create(number);
  } catch (error) {
    if (error?.code === "P2002" && !requested) {
      return create(await nextDocumentNumber(prefix));
    }
    throw error;
  }
}

/**
 * Clean and price incoming lines. Totals are always computed on the server,
 * never trusted from the browser.
 */
export function priceLines(rawLines = []) {
  const lines = rawLines
    .filter((l) => l && (l.description || l.productId) && toNumber(l.unitPrice) >= 0)
    .map((l) => ({
      productId: l.productId || null,
      description: l.description?.toString().slice(0, 500) || null,
      quantity: toNumber(l.quantity) || 1,
      unit: l.unit?.toString().slice(0, 30) || null,
      unitPrice: toNumber(l.unitPrice),
      taxPercent: l.taxPercent === null || l.taxPercent === undefined || l.taxPercent === "" ? 0 : toNumber(l.taxPercent),
    }));
  return computeDocumentTotals(lines);
}

/** Sum of payments recorded on an invoice or bill. */
export function paidSoFar(payments = []) {
  return round2(payments.reduce((sum, p) => sum + toNumber(p.amount), 0));
}

/**
 * Status after payments change. Paid in full → PAID, part paid → PARTIAL,
 * nothing paid → back to `unpaidStatus` (SENT for invoices, CONFIRMED for bills).
 */
export function statusAfterPayments(total, payments, unpaidStatus) {
  return paymentStatus(total, paidSoFar(payments)) ?? unpaidStatus;
}
