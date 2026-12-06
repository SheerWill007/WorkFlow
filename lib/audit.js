import prisma from "./prisma";

/**
 * Record who changed what, for the Audit Log page.
 * Never throws: a logging failure must not break the action being logged.
 *
 * @param {object} entry
 * @param {{id?: string}|null} entry.user  the signed-in user (or null for system actions)
 * @param {string} entry.action    CREATE, UPDATE, DELETE, APPROVE, REJECT, STATUS, PAYMENT...
 * @param {string} entry.entity    Project, Task, SalesOrder, CustomerInvoice, VendorBill, User...
 * @param {string} [entry.entityId]
 * @param {string} entry.summary   human-readable sentence
 * @param {object} [entry.metadata]
 */
export async function logAction({ user, action, entity, entityId, summary, metadata }) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: user?.id ?? null,
        action,
        entity,
        entityId: entityId ?? null,
        summary: String(summary).slice(0, 500),
        metadata: metadata ?? undefined,
      },
    });
  } catch (error) {
    console.error("[audit] could not record action:", error.message);
  }
}

/** ₹ amount for audit summaries. */
export function inr(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}
