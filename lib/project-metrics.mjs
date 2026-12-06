/**
 * Pure money and progress maths for projects and documents.
 *
 * This module has no imports on purpose: it is shared by API routes,
 * the seed script (plain Node) and unit tests.
 */

/** Statuses that make an order count towards a project's numbers. */
export const COUNTED_ORDER_STATUSES = ["CONFIRMED", "DONE"];

/** Vendor bill statuses that do not count as a real cost yet. */
export const UNCOUNTED_BILL_STATUSES = ["DRAFT", "CANCELLED", "REJECTED"];

/** Convert a Prisma Decimal, string, number or null to a plain number. */
export function toNumber(value) {
  if (value === null || value === undefined || value === "") return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Round to 2 decimal places (paise), avoiding floating point drift. */
export function round2(n) {
  return Math.round((toNumber(n) + Number.EPSILON) * 100) / 100;
}

function sum(values) {
  return values.reduce((acc, v) => acc + toNumber(v), 0);
}

/**
 * Cost of one timesheet entry.
 * Uses the stored amount when present, otherwise hours × the rate snapshot,
 * otherwise hours × the user's current hourly rate.
 */
export function timesheetCost(entry) {
  if (entry.amount !== null && entry.amount !== undefined) return toNumber(entry.amount);
  const rate =
    entry.rate !== null && entry.rate !== undefined
      ? toNumber(entry.rate)
      : toNumber(entry.user?.hourlyRate);
  return toNumber(entry.hours) * rate;
}

/**
 * Revenue, cost and profit for one project.
 *
 * Revenue: confirmed sales orders.
 * Cost:    confirmed purchase orders
 *        + vendor bills that are not linked to a purchase order (those are already counted)
 *        + approved expenses
 *        + labour (hours × rate).
 */
export function computeProjectFinancials({
  salesOrders = [],
  purchaseOrders = [],
  vendorBills = [],
  expenses = [],
  timesheets = [],
} = {}) {
  const revenue = sum(
    salesOrders.filter((so) => COUNTED_ORDER_STATUSES.includes(so.status)).map((so) => so.total)
  );
  const purchases = sum(
    purchaseOrders.filter((po) => COUNTED_ORDER_STATUSES.includes(po.status)).map((po) => po.total)
  );
  const directBills = sum(
    vendorBills
      .filter((b) => !b.purchaseOrderId && !UNCOUNTED_BILL_STATUSES.includes(b.status))
      .map((b) => b.total)
  );
  const expenseCost = sum(expenses.filter((e) => e.approved).map((e) => e.amount));
  const labour = sum(timesheets.map(timesheetCost));
  const cost = purchases + directBills + expenseCost + labour;

  return {
    revenue: round2(revenue),
    cost: round2(cost),
    profit: round2(revenue - cost),
    breakdown: {
      purchases: round2(purchases),
      vendorBills: round2(directBills),
      expenses: round2(expenseCost),
      labour: round2(labour),
    },
  };
}

/** Percentage of tasks that are done, 0–100. */
export function computeProgress(tasks = []) {
  if (!tasks.length) return 0;
  const done = tasks.filter((t) => t.status === "DONE").length;
  return Math.round((done / tasks.length) * 100);
}

/**
 * Line amounts and document totals.
 * Each line: { quantity, unitPrice, taxPercent }.
 * Returns the lines with `amount` filled in, plus subtotal, taxTotal and total.
 */
export function computeDocumentTotals(lines = []) {
  let subtotal = 0;
  let taxTotal = 0;
  const priced = lines.map((line) => {
    const quantity = toNumber(line.quantity ?? 1);
    const unitPrice = toNumber(line.unitPrice);
    const amount = round2(quantity * unitPrice);
    const tax = round2((amount * toNumber(line.taxPercent)) / 100);
    subtotal += amount;
    taxTotal += tax;
    return { ...line, quantity, unitPrice, amount };
  });
  subtotal = round2(subtotal);
  taxTotal = round2(taxTotal);
  return { lines: priced, subtotal, taxTotal, total: round2(subtotal + taxTotal) };
}

/**
 * Payment status of an invoice or vendor bill from what has been paid so far.
 * Returns "PAID", "PARTIAL", or null when nothing has been paid (keep the current status).
 */
export function paymentStatus(total, paid) {
  const t = round2(total);
  const p = round2(paid);
  if (p <= 0) return null;
  if (p >= t - 0.005) return "PAID";
  return "PARTIAL";
}
