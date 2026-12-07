import { createHash, randomBytes } from "crypto";
import prisma from "./prisma";

/**
 * Password reset tokens, stored in NextAuth's VerificationToken table.
 * Only a SHA-256 hash of the token is stored, so a database leak can't be used
 * to reset anyone's password. Tokens expire after an hour and work once.
 */

const PREFIX = "password-reset:";
const TTL_MS = 60 * 60 * 1000;

const hash = (token) => createHash("sha256").update(token).digest("hex");

/** Create a fresh token for a user (replacing older ones). Returns the raw token for the email link. */
export async function createResetToken(userId) {
  const identifier = PREFIX + userId;
  const token = randomBytes(32).toString("base64url");
  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier } }),
    prisma.verificationToken.create({ data: { identifier, token: hash(token), expires: new Date(Date.now() + TTL_MS) } }),
  ]);
  return token;
}

/** True when a reset email went out for this user in the last minute (simple flood guard). */
export async function recentlyRequested(userId) {
  const latest = await prisma.verificationToken.findFirst({
    where: { identifier: PREFIX + userId },
    orderBy: { expires: "desc" },
    select: { expires: true },
  });
  return Boolean(latest && latest.expires.getTime() - TTL_MS > Date.now() - 60 * 1000);
}

/** The user id a valid, unexpired token belongs to, or null. */
export async function findUserIdForToken(token) {
  const row = await prisma.verificationToken.findUnique({ where: { token: hash(token) } });
  if (!row || !row.identifier.startsWith(PREFIX) || row.expires < new Date()) return null;
  return row.identifier.slice(PREFIX.length);
}

/** Remove every reset token for a user (after a successful reset). */
export async function clearResetTokens(userId) {
  await prisma.verificationToken.deleteMany({ where: { identifier: PREFIX + userId } });
}
