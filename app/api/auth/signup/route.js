import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { signupApiSchema } from "@/lib/validations";

/**
 * POST /api/auth/signup
 * Create an account. Every new account waits for an admin to approve it,
 * and nobody can sign themselves up as ADMIN.
 */
export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = signupApiSchema.safeParse({
      ...body,
      email: typeof body.email === "string" ? body.email.trim().toLowerCase() : body.email,
      name: typeof body.name === "string" ? body.name.trim() : body.name,
    });

    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return NextResponse.json(
        { error: first?.message ?? "Invalid sign-up details", field: first?.path?.[0] },
        { status: 400 }
      );
    }

    const { email, password, name, role } = parsed.data;

    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "User with this email already exists" },
        { status: 409 }
      );
    }

    const user = await prisma.user.create({
      data: {
        email,
        password: await hashPassword(password),
        name,
        role,
        isApproved: false,
        approvedAt: null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isApproved: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      { message: "User created successfully", user, needsApproval: true },
      { status: 201 }
    );
  } catch (error) {
    console.error("Signup error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
