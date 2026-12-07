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

const URL_SETTINGS = new Set(["DATABASE_URL", "DIRECT_URL", "DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING"]);
const NUMERIC_OPTIONS = [
  "connect_timeout",
  "pool_timeout",
  "socket_timeout",
  "connection_limit",
  "statement_cache_size",
  "max_idle_connection_lifetime",
  "max_connection_lifetime",
];

/**
 * A connection URL as Prisma will accept it. A URL never contains quotes, spaces or
 * line breaks, so anything from the first one on is pasted debris and is dropped.
 * Numeric options keep only their leading digits (and are removed when empty), since
 * `connect_timeout=15"` or an empty value makes Prisma reject the whole URL (P1013).
 */
export function tidyUrl(value) {
  const cut = tidyValue(value).split(/["'\s]/)[0];
  const query = cut.indexOf("?");
  if (query === -1) return cut;
  const params = cut.slice(query + 1).split("&").filter(Boolean);
  const kept = [];
  for (const param of params) {
    const [key, raw = ""] = param.split("=");
    if (!NUMERIC_OPTIONS.includes(key)) kept.push(param);
    else if (/^\d+/.test(raw)) kept.push(`${key}=${raw.match(/^\d+/)[0]}`);
  }
  return kept.length ? `${cut.slice(0, query)}?${kept.join("&")}` : cut.slice(0, query);
}

/** The options part of a connection URL, which never holds the password. */
export function urlOptions(value = "") {
  const query = value.indexOf("?");
  return query === -1 ? "(none)" : JSON.stringify(value.slice(query + 1));
}

export function applyEnvFallbacks(env = process.env) {
  for (const name of TIDY) {
    if (typeof env[name] === "string") {
      const clean = URL_SETTINGS.has(name) ? tidyUrl(env[name]) : tidyValue(env[name]);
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
