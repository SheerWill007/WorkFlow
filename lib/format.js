/**
 * Display helpers shared by pages (safe in the browser).
 */

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

/** ₹1,23,456.00 */
export function formatINR(amount) {
  return inrFormatter.format(Number(amount || 0));
}

/** Compact rupees for cards: ₹6.2L, ₹1.4Cr, ₹950 */
export function formatINRCompact(amount) {
  const n = Number(amount || 0);
  const abs = Math.abs(n);
  if (abs >= 1e7) return `₹${(n / 1e7).toFixed(abs >= 1e8 ? 0 : 1)}Cr`;
  if (abs >= 1e5) return `₹${(n / 1e5).toFixed(abs >= 1e6 ? 0 : 1)}L`;
  if (abs >= 1e3) return `₹${(n / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}K`;
  return `₹${Math.round(n)}`;
}

/** 6 Dec 2026 */
export function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** 6 Dec 2026, 5:40 pm */
export function formatDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** yyyy-mm-dd for <input type="date"> */
export function toDateInput(value) {
  const d = value ? new Date(value) : new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export const PAYMENT_METHODS = ["Bank transfer", "UPI", "Card", "Cheque", "Cash"];

const OPEN_STATUSES = ["SENT", "CONFIRMED", "PARTIAL", "APPROVED"];

/** An invoice or bill that is unpaid and past its due date. */
export function isOverdue(doc) {
  if (!doc?.dueDate || !OPEN_STATUSES.includes(doc.status)) return false;
  return new Date(doc.dueDate) < new Date(new Date().toDateString());
}

/** Amount still owed on an invoice or bill. */
export function outstanding(doc) {
  const paid = (doc?.payments ?? []).reduce((sum, p) => sum + Number(p.amount || 0), 0);
  return Math.max(0, Math.round((Number(doc?.total || 0) - paid) * 100) / 100);
}
