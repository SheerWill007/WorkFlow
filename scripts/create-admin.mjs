/**
 * Create (or promote) the first admin account. Use this in production instead of the demo seed.
 *
 *   ADMIN_EMAIL=you@company.com ADMIN_PASSWORD='a long passphrase' ADMIN_NAME='Your Name' npm run admin:create
 *
 * The password must be at least 12 characters. It is hashed before it is stored
 * and is never printed.
 */
import { createPrismaClient } from "../lib/prisma-client.mjs";
import bcrypt from "bcryptjs";

const prisma = createPrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "Administrator";

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Set ADMIN_EMAIL to a valid email address.");
  }
  if (!password || password.length < 12) {
    throw new Error("Set ADMIN_PASSWORD to at least 12 characters.");
  }

  const hashed = await bcrypt.hash(password, 12);
  const now = new Date();
  const user = await prisma.user.upsert({
    where: { email },
    update: { role: "ADMIN", isApproved: true, approvedAt: now, password: hashed, name },
    create: { email, name, role: "ADMIN", isApproved: true, approvedAt: now, emailVerified: now, password: hashed },
    select: { email: true, role: true },
  });
  console.log(`Admin ready: ${user.email} (${user.role}). Sign in at /login.`);
}

main()
  .catch((err) => {
    console.error(err.message ?? err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
