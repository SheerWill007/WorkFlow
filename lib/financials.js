import prisma from "./prisma";
import cache from "./cache";
import { computeProjectFinancials, computeProgress } from "./project-metrics.mjs";

/**
 * Recalculate a project's revenue and cost and store them on the project.
 *
 * Revenue: confirmed sales orders.
 * Cost: confirmed purchase orders, vendor bills not tied to a purchase order,
 * approved expenses, and labour (timesheet hours × rate).
 * See lib/project-metrics.mjs for the exact rules.
 *
 * @param {string} projectId
 * @returns {Promise<{revenue:number, cost:number, profit:number}|null>}
 */
export async function syncProjectFinancials(projectId) {
  if (!projectId) return null;
  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        salesOrders: { select: { status: true, total: true } },
        purchaseOrders: { select: { status: true, total: true } },
        vendorBills: { select: { status: true, total: true, purchaseOrderId: true } },
        expenses: { select: { approved: true, amount: true } },
        tasks: {
          select: {
            timesheets: {
              select: { hours: true, rate: true, amount: true, user: { select: { hourlyRate: true } } },
            },
          },
        },
      },
    });
    if (!project) return null;

    const money = computeProjectFinancials({
      salesOrders: project.salesOrders,
      purchaseOrders: project.purchaseOrders,
      vendorBills: project.vendorBills,
      expenses: project.expenses,
      timesheets: project.tasks.flatMap((t) => t.timesheets),
    });

    await prisma.project.update({
      where: { id: projectId },
      data: { totalRevenue: money.revenue, totalCost: money.cost },
    });

    // Dashboards cache analytics; drop the cache so they show the new numbers.
    cache.clear();
    return money;
  } catch (error) {
    console.error(`Error syncing financials for project ${projectId}:`, error);
    return null;
  }
}

/**
 * Recalculate a project's progress (% of tasks done) and store it.
 * @param {string} projectId
 */
export async function syncProjectProgress(projectId) {
  if (!projectId) return null;
  try {
    const tasks = await prisma.task.findMany({ where: { projectId }, select: { status: true } });
    const progressPct = computeProgress(tasks);
    await prisma.project.update({ where: { id: projectId }, data: { progressPct } });
    cache.clear();
    return progressPct;
  } catch (error) {
    console.error(`Error syncing progress for project ${projectId}:`, error);
    return null;
  }
}

/** Recalculate both money and progress. */
export async function syncProject(projectId) {
  if (!projectId) return;
  await Promise.all([syncProjectFinancials(projectId), syncProjectProgress(projectId)]);
}

/** Project id of a task, for routes that only know the task. */
export async function projectIdForTask(taskId) {
  if (!taskId) return null;
  const task = await prisma.task.findUnique({ where: { id: taskId }, select: { projectId: true } });
  return task?.projectId ?? null;
}
