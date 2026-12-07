import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

/**
 * Runs before matching requests (Next.js 16 "proxy", formerly "middleware").
 *
 * Signed-out visitors are sent to /login; signed-out API calls get a 401.
 * Role, approval and per-record checks happen in each route (lib/rbac.js).
 */
export async function proxy(request) {
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
  if (token) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("callbackUrl", pathname + search);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/assistant/:path*",
    "/admin-test/:path*",
    "/auth/role-setup",
    "/auth/pending-approval",
    // Every API route except /api/auth/* (sign-in, sign-up, password reset) and /api/health
    "/api/((?!auth|health).*)",
  ],
};
