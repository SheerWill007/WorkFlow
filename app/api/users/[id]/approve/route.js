import { NextResponse, after } from "next/server";
import prisma from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { sendAccountApprovedEmail } from "@/lib/email";
import { logAction } from "@/lib/audit";

/**
 * POST /api/users/[id]/approve
 * Approve a user and allow them to access the system
 */
export async function POST(req, context) {
  const authResult = await requirePermission(req, 'users', 'update');

  if (authResult.error) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const params = await context.params;
    const existing = await prisma.user.findUnique({ where: { id: params.id }, select: { role: true, isApproved: true } });
    if (!existing) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    if (!existing.role) {
      return NextResponse.json({ error: "This person hasn't chosen a role yet" }, { status: 400 });
    }

    const user = await prisma.user.update({
      where: { id: params.id },
      data: {
        isApproved: true,
        approvedAt: new Date(),
        approvedBy: authResult.user.id,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isApproved: true,
        approvedAt: true,
      },
    });

    await logAction({
      user: authResult.user,
      action: "APPROVE",
      entity: "User",
      entityId: user.id,
      summary: `Approved ${user.name || user.email} as ${user.role.replace("_", " ").toLowerCase()}`,
    });
    if (!existing.isApproved) {
      after(() => sendAccountApprovedEmail({ to: user.email, name: user.name }));
    }

    return NextResponse.json({
      success: true,
      message: 'User approved successfully',
      user
    });
  } catch (error) {
    console.error('Error approving user:', error);
    return NextResponse.json(
      { error: 'Failed to approve user' },
      { status: 500 }
    );
  }
}
