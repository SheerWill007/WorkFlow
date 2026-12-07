import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { resetPasswordSchema } from "@/lib/validations";
import { clearResetTokens, findUserIdForToken } from "@/lib/password-reset";
import { logAction } from "@/lib/audit";

/** POST /api/auth/reset-password  { token, password } */
export async function POST(req) {
  try {
    const parsed = resetPasswordSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
    }

    const userId = await findUserIdForToken(parsed.data.token);
    if (!userId) {
      return NextResponse.json({ error: "This reset link has expired or was already used. Ask for a new one." }, { status: 400 });
    }

    await prisma.user.update({ where: { id: userId }, data: { password: await hashPassword(parsed.data.password) } });
    await clearResetTokens(userId);
    await logAction({ user: { id: userId }, action: "UPDATE", entity: "User", entityId: userId, summary: "Reset their password" });

    return NextResponse.json({ message: "Password updated. You can sign in now." });
  } catch (error) {
    console.error("Reset password error:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
