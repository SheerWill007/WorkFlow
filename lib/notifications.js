import { after } from "next/server";
import prisma from "./prisma";
import { sendApprovalRequestEmail } from "./email";

/**
 * Tell the people who can approve a sales order that one is waiting:
 * the project's manager (if any) and every admin. Emails go out after the
 * response is sent, so the person submitting the order isn't kept waiting.
 */
export async function notifyApprovers({ salesOrder, requestedBy }) {
  try {
    const recipients = await prisma.user.findMany({
      where: {
        isApproved: true,
        OR: [
          { role: "ADMIN" },
          ...(salesOrder.project?.managerId ? [{ id: salesOrder.project.managerId }] : []),
        ],
      },
      select: { id: true, email: true, name: true },
    });
    const others = recipients.filter((r) => r.id !== requestedBy?.id && r.email);
    if (others.length === 0) return;

    after(async () => {
      for (const r of others) {
        await sendApprovalRequestEmail({
          to: r.email,
          name: r.name,
          documentLabel: "Sales order",
          number: salesOrder.number,
          total: salesOrder.total,
          requestedBy: requestedBy?.name,
          path: `/dashboard/sales-orders/${salesOrder.id}`,
        });
      }
    });
  } catch (error) {
    console.error("[notify] could not notify approvers:", error.message);
  }
}
