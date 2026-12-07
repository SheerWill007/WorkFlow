import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { deleteStoredFile } from "@/lib/storage";
import { findAccessibleTask } from "@/lib/task-access";
import { logAction } from "@/lib/audit";

/** DELETE /api/tasks/[id]/attachments/[attachmentId]: the uploader, the project's manager or an admin. */
export async function DELETE(req, { params }) {
  const { user, response } = await authorize({ resource: "tasks", action: "read" });
  if (response) return response;
  const { id, attachmentId } = await params;

  const task = await findAccessibleTask(user, id);
  const attachment = await prisma.attachment.findUnique({ where: { id: attachmentId } });
  if (!task || !attachment || attachment.taskId !== id) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }
  const allowed =
    user.role === "ADMIN" ||
    attachment.uploadedById === user.id ||
    (user.role === "PROJECT_MANAGER" && task.project.managerId === user.id);
  if (!allowed) return NextResponse.json({ error: "You can only remove files you added" }, { status: 403 });

  await prisma.attachment.delete({ where: { id: attachmentId } });
  await deleteStoredFile(attachment.url);
  await logAction({ user, action: "DELETE", entity: "Task", entityId: id, summary: `Removed ${attachment.filename} from "${task.title}"` });
  return NextResponse.json({ message: "Attachment removed" });
}
