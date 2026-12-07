import prisma from "./prisma";

/**
 * Can this user see the task? Admins, finance and sales see everything (read-only);
 * project managers see tasks in projects they manage or belong to; team members see
 * tasks assigned to them or in projects they belong to.
 * Returns the task (with projectId and project.managerId) or null.
 */
export async function findAccessibleTask(user, taskId) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      title: true,
      projectId: true,
      assigneeId: true,
      project: { select: { managerId: true, members: { where: { userId: user.id, isActive: true }, select: { id: true } } } },
    },
  });
  if (!task) return null;
  if (["ADMIN", "FINANCE", "SALES"].includes(user.role)) return task;
  const isMember = task.project.members.length > 0;
  if (user.role === "PROJECT_MANAGER" && (task.project.managerId === user.id || isMember)) return task;
  if (user.role === "TEAM_MEMBER" && (task.assigneeId === user.id || isMember)) return task;
  return null;
}
