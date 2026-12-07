import { NextResponse, after } from "next/server";
import prisma from "@/lib/prisma";
import { forgotPasswordSchema } from "@/lib/validations";
import { appUrl, sendPasswordResetEmail } from "@/lib/email";
import { createResetToken, recentlyRequested } from "@/lib/password-reset";

const GENERIC = { message: "If that email has an account, we've sent a link to reset the password." };

/**
 * POST /api/auth/forgot-password  { email }
 * Always answers the same way, so it can't be used to discover who has an account.
 */
export async function POST(req) {
  try {
    const parsed = forgotPasswordSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Enter a valid email" }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: { email: { equals: parsed.data.email.trim(), mode: "insensitive" } },
      select: { id: true, email: true, name: true },
    });

    if (user && !(await recentlyRequested(user.id))) {
      const token = await createResetToken(user.id);
      const resetUrl = appUrl(`/reset-password?token=${encodeURIComponent(token)}`);
      after(() => sendPasswordResetEmail({ to: user.email, name: user.name, resetUrl }));
    }

    return NextResponse.json(GENERIC);
  } catch (error) {
    console.error("Forgot password error:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
