import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import { applyEnvFallbacks } from "./env-fallbacks.mjs";

/**
 * Builds the Prisma client.
 *
 * For Neon databases, queries go through Neon's serverless driver over secure
 * WebSockets (port 443). That survives Neon's compute sleeping, suits Vercel's
 * serverless functions, and works on networks that block Postgres' port 5432.
 * Any other Postgres (for example the one CI starts) uses Prisma's normal TCP
 * connection. Set DATABASE_DRIVER=tcp or DATABASE_DRIVER=neon to force either.
 *
 * Migrations (`prisma migrate`) always use DIRECT_URL over TCP.
 */

// Connection-string options that only Prisma's own engine understands.
const PRISMA_ENGINE_PARAMS = [
  "pgbouncer",
  "pool_timeout",
  "max_idle_connection_lifetime",
  "max_connection_lifetime",
  "connection_limit",
  "connect_timeout",
  "socket_timeout",
  "statement_cache_size",
];

export function usesNeonDriver(url = process.env.DATABASE_URL) {
  if (process.env.DATABASE_DRIVER === "tcp") return false;
  if (process.env.DATABASE_DRIVER === "neon") return true;
  try {
    return new URL(url).hostname.endsWith(".neon.tech");
  } catch {
    return false;
  }
}

function driverConnectionString(url) {
  const parsed = new URL(url);
  for (const param of PRISMA_ENGINE_PARAMS) parsed.searchParams.delete(param);
  return parsed.toString();
}

export function createPrismaClient(options = {}) {
  applyEnvFallbacks();
  const url = process.env.DATABASE_URL;
  if (url && usesNeonDriver(url)) {
    if (typeof WebSocket !== "undefined") neonConfig.webSocketConstructor = WebSocket;
    const adapter = new PrismaNeon({ connectionString: driverConnectionString(url) });
    return new PrismaClient({ ...options, adapter });
  }
  return new PrismaClient(options);
}
