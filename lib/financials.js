import prisma from "./prisma";
import cache from "./cache";

/**
 * Synchronize project totalRevenue and totalCost based on approved/confirmed Sales and Purchase Orders.
 * Also clears the analytics cache to ensure immediate updates across all dashboards.
 * 
 * @param {string} projectId - The ID of the project to sync
 */
export async function syncProjectFinancials(projectId) {
  if (!projectId) return;

  try {
    // 1. Calculate total revenue from Sales Orders in 'CONFIRMED' status
    const salesAgg = await prisma.salesOrder.aggregate({
      _sum: {
        total: true,
      },
      where: {
        projectId,
        status: 'CONFIRMED',
      },
    });

    // 2. Calculate total cost from Purchase Orders in 'CONFIRMED' status
    const purchaseAgg = await prisma.purchaseOrder.aggregate({
      _sum: {
        total: true,
      },
      where: {
        projectId,
        status: 'CONFIRMED',
      },
    });

    const totalRevenue = salesAgg._sum.total ? parseFloat(salesAgg._sum.total.toString()) : 0;
    const totalCost = purchaseAgg._sum.total ? parseFloat(purchaseAgg._sum.total.toString()) : 0;

    // 3. Update Project financials in DB
    await prisma.project.update({
      where: { id: projectId },
      data: {
        totalRevenue,
        totalCost,
      },
    });

    // 4. Invalidate the in-memory cache to sync all dashboards
    cache.clear();
    
    console.log(`Successfully synced project financials for ${projectId}: Revenue = ₹${totalRevenue}, Cost = ₹${totalCost}`);
  } catch (error) {
    console.error(`Error in syncProjectFinancials for project ${projectId}:`, error);
  }
}
