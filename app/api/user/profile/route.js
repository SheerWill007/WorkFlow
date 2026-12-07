import { NextResponse } from "next/server";
import { authorize } from "@/lib/rbac";
import prisma from "@/lib/prisma";

/** Roles a person may choose for themselves at first sign-in. ADMIN is never self-selected. */
const SELF_SELECTABLE_ROLES = ["PROJECT_MANAGER", "TEAM_MEMBER", "SALES", "FINANCE"];

export async function GET(req) {
  try {
    const { session, response: authResponse } = await authorize({ allowUnapproved: true });
    if (authResponse) return authResponse;

    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        hourlyRate: true,
        avatarUrl: true,
        image: true,
        isApproved: true,
        approvedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ user }, { status: 200 });
  } catch (error) {
    console.error("Get profile error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function PUT(req) {
  try {
    const { session, response: authResponse } = await authorize({ allowUnapproved: true });
    if (authResponse) return authResponse;

    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { name, role, hourlyRate, avatarUrl } = await req.json();

    // Validation
    if (!name || name.trim().length === 0) {
      return NextResponse.json(
        { error: "Name is required" },
        { status: 400 }
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, role: true },
    });

    if (!existingUser) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    // Roles: a user may pick their role once (first sign-in with Google), never ADMIN.
    // After that only an admin can change it, from the Users page.
    const updateData = { name: name.trim() };
    if (role && role !== existingUser.role) {
      if (existingUser.role) {
        return NextResponse.json(
          { error: "Only an admin can change your role." },
          { status: 403 }
        );
      }
      if (!SELF_SELECTABLE_ROLES.includes(role)) {
        return NextResponse.json({ error: "Invalid role" }, { status: 400 });
      }
      updateData.role = role; // still needs admin approval
    }

    if (hourlyRate !== undefined) {
      const rate = hourlyRate === null || hourlyRate === "" ? null : Number(hourlyRate);
      if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 1000000)) {
        return NextResponse.json({ error: "Hourly rate must be a positive number" }, { status: 400 });
      }
      updateData.hourlyRate = rate;
    }

    if (avatarUrl !== undefined) {
      const url = typeof avatarUrl === "string" ? avatarUrl.trim() : "";
      if (url && !/^(https:\/\/|\/uploads\/)/.test(url)) {
        return NextResponse.json({ error: "Invalid avatar URL" }, { status: 400 });
      }
      updateData.avatarUrl = url || null;
    }

    // Update user
    const updatedUser = await prisma.user.update({
      where: { id: existingUser.id },
      data: updateData,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        hourlyRate: true,
        avatarUrl: true,
        image: true,
        isApproved: true,
        updatedAt: true,
      },
    });

    return NextResponse.json(
      {
        message: "Profile updated successfully",
        user: updatedUser,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Update profile error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
