/**
 * Tidy and fill in OneFlow's settings. Safe to call any number of times.
 *
 * - Values pasted into a dashboard often keep the quotes or spaces from a .env line
 *   (`"postgresql://…"`). Those are stripped from the settings below, because a
 *   stray quote makes the database URL invalid.
 * - DIRECT_URL (used by `prisma migrate`) ← DATABASE_URL_UNPOOLED or POSTGRES_URL_NON_POOLING
 * - NEXTAUTH_URL on Vercel production ← the project's production domain, so sign-in
 *   and email links never point at a protected per-deployment URL
 */
const TIDY = [
  "DATABASE_URL",
  "DIRECT_URL",
  "DATABASE_URL_UNPOOLED",
  "POSTGRES_URL_NON_POOLING",
  "NEXTAUTH_URL",
  "NEXTAUTH_SECRET",
];

/** Remove surrounding whitespace and quotes, e.g. `"value"` or `'value'` or `value"`. */
export function tidyValue(value) {
  return value.trim().replace(/^["']+|["']+$/g, "").trim();
}

export function applyEnvFallbacks(env = process.env) {
  for (const name of TIDY) {
    if (typeof env[name] === "string") {
      const clean = tidyValue(env[name]);
      if (clean !== env[name]) env[name] = clean;
    }
  }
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
