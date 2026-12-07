import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { uploadBuffer } from "@/lib/storage";
import { findAccessibleTask } from "@/lib/task-access";
import { logAction } from "@/lib/audit";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = [
  /^image\/(png|jpe?g|gif|webp|svg\+xml)$/,
  /^application\/pdf$/,
  /^text\/(plain|csv|markdown)$/,
  /^application\/(zip|x-zip-compressed)$/,
  /^application\/vnd\.openxmlformats-officedocument\./,
  /^application\/(msword|vnd\.ms-excel|vnd\.ms-powerpoint)$/,
];

/** GET /api/tasks/[id]/attachments */
export async function GET(req, { params }) {
  const { user, response } = await authorize({ resource: "tasks", action: "read" });
  if (response) return response;
  const { id } = await params;
  if (!(await findAccessibleTask(user, id))) return NextResponse.json({ error: "Task not found" }, { status: 404 });

  const attachments = await prisma.attachment.findMany({
    where: { taskId: id },
    include: { uploadedBy: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(attachments);
}

/** POST /api/tasks/[id]/attachments  (multipart form with a "file" field, up to 10 MB) */
export async function POST(req, { params }) {
  try {
    const { user, response } = await authorize({ resource: "tasks", action: "read" });
    if (response) return response;
    const { id } = await params;
    const task = await findAccessibleTask(user, id);
    if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 });
    if (["FINANCE", "SALES"].includes(user.role)) {
      return NextResponse.json({ error: "Only the project team can add files" }, { status: 403 });
    }

    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") return NextResponse.json({ error: "Choose a file to upload" }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ error: "Files can be up to 10 MB" }, { status: 400 });
    if (!ALLOWED.some((re) => re.test(file.type))) {
      return NextResponse.json({ error: "Upload an image, PDF, text, Office or zip file" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const stored = await uploadBuffer(buffer, file.name, file.type, `attachments/${id}`);
    const attachment = await prisma.attachment.create({
      data: {
        taskId: id,
        uploadedById: user.id,
        url: stored.url,
        filename: file.name.slice(0, 200),
        mimeType: file.type,
        size: file.size,
      },
      include: { uploadedBy: { select: { id: true, name: true } } },
    });
    await logAction({ user, action: "CREATE", entity: "Task", entityId: id, summary: `Attached ${attachment.filename} to "${task.title}"` });
    return NextResponse.json(attachment, { status: 201 });
  } catch (error) {
    console.error("Attachment upload error:", error);
    return NextResponse.json({ error: error.message || "Upload failed" }, { status: 500 });
  }
}
