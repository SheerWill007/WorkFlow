import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { logAction } from "@/lib/audit";

const ROLES = ["ADMIN", "PROJECT_MANAGER", "TEAM_MEMBER", "SALES", "FINANCE"];

/**
 * GET /api/users/[id]
 * Get a specific user
 */
export async function GET(req, context) {
  const authResult = await requirePermission(req, 'users', 'read');
  
  if (authResult.error) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const params = await context.params;
    const user = await prisma.user.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarUrl: true,
        image: true,
        hourlyRate: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            assignedTasks: true,
            timesheets: true,
            expenses: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(user);
  } catch (error) {
    console.error('Error fetching user:', error);
    return NextResponse.json(
      { error: 'Failed to fetch user' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/users/[id]
 * Update a user
 */
export async function PATCH(req, context) {
  const authResult = await requirePermission(req, 'users', 'update');
  
  if (authResult.error) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const params = await context.params;
    const body = await req.json();
    const { role, hourlyRate, name } = body;

    const updateData = {};
    if (role !== undefined) {
      if (!ROLES.includes(role)) {
        return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
      }
      // Keep at least one way back in: admins can't remove their own admin role.
      if (params.id === authResult.user.id && role !== 'ADMIN') {
        return NextResponse.json({ error: "You can't remove your own admin role" }, { status: 400 });
      }
      updateData.role = role;
    }
    if (hourlyRate !== undefined) {
      const rate = hourlyRate === null || hourlyRate === '' ? null : Number(hourlyRate);
      if (rate !== null && (!Number.isFinite(rate) || rate < 0)) {
        return NextResponse.json({ error: 'Hourly rate must be a positive number' }, { status: 400 });
      }
      updateData.hourlyRate = rate;
    }
    if (name !== undefined) updateData.name = String(name).trim().slice(0, 100);

    const user = await prisma.user.update({
      where: { id: params.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        hourlyRate: true,
        updatedAt: true,
      },
    });

    await logAction({
      user: authResult.user,
      action: 'UPDATE',
      entity: 'User',
      entityId: user.id,
      summary: role !== undefined ? `Set ${user.name || user.email}'s role to ${user.role.replace('_', ' ').toLowerCase()}` : `Updated ${user.name || user.email}`,
    });
    return NextResponse.json(user);
  } catch (error) {
    console.error('Error updating user:', error);
    return NextResponse.json(
      { error: 'Failed to update user' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/users/[id]
 * Delete a user
 */
export async function DELETE(req, context) {
  const authResult = await requirePermission(req, 'users', 'delete');
  
  if (authResult.error) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const params = await context.params;
    // Prevent deleting yourself
    if (authResult.user.id === params.id) {
      return NextResponse.json(
        { error: 'Cannot delete your own account' },
        { status: 400 }
      );
    }

    const deleted = await prisma.user.delete({
      where: { id: params.id },
      select: { name: true, email: true },
    });
    await logAction({ user: authResult.user, action: 'DELETE', entity: 'User', entityId: params.id, summary: `Deleted user ${deleted.name || deleted.email}` });

    return NextResponse.json({ success: true, message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error);
    return NextResponse.json(
      { error: 'Failed to delete user' },
      { status: 500 }
    );
  }
}
