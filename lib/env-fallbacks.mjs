/**
 * Fill in OneFlow's settings from the names Vercel and its Neon integration use,
 * when ours aren't set. Safe to call any number of times.
 *
 * - DIRECT_URL (used by `prisma migrate`) ← DATABASE_URL_UNPOOLED or POSTGRES_URL_NON_POOLING
 * - NEXTAUTH_URL on Vercel production ← the project's production domain, so sign-in
 *   and email links never point at a protected per-deployment URL
 */
export function applyEnvFallbacks(env = process.env) {
  // process.env turns undefined into the string "undefined", so only assign real values.
  const fill = (name, value) => {
    if (!env[name] && value) env[name] = value;
  };
  fill("DIRECT_URL", env.DATABASE_URL_UNPOOLED || env.POSTGRES_URL_NON_POOLING);
  if (env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL) {
    fill("NEXTAUTH_URL", `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  return env;
}
