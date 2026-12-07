/**
 * Apply pending Prisma migrations to a Neon database over secure WebSockets (port 443).
 *
 *   npm run db:deploy:https
 *
 * Same result as `prisma migrate deploy`, for networks that block Postgres' port 5432
 * (some offices, campuses and public Wi-Fi). Each migration runs in a transaction and is
 * recorded in `_prisma_migrations` with the same checksum Prisma uses, so later
 * `prisma migrate deploy` runs (for example on Vercel) treat it as applied.
 */
import { createHash, randomUUID } from "node:crypto";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { Pool, neonConfig } from "@neondatabase/serverless";

const MIGRATIONS_DIR = path.join(process.cwd(), "prisma", "migrations");
const ENGINE_PARAMS = ["pgbouncer", "pool_timeout", "max_idle_connection_lifetime", "connection_limit", "connect_timeout", "socket_timeout"];

function connectionString() {
  const raw = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!raw) throw new Error("Set DIRECT_URL (or DATABASE_URL) in .env first.");
  const url = new URL(raw);
  if (!url.hostname.endsWith(".neon.tech")) throw new Error("This script only talks to Neon. Use `npm run db:deploy` for other databases.");
  for (const p of ENGINE_PARAMS) url.searchParams.delete(p);
  return url.toString();
}

async function main() {
  if (typeof WebSocket !== "undefined") neonConfig.webSocketConstructor = WebSocket;
  const pool = new Pool({ connectionString: connectionString() });
  const client = await pool.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" VARCHAR(36) PRIMARY KEY NOT NULL,
      "checksum" VARCHAR(64) NOT NULL,
      "finished_at" TIMESTAMPTZ,
      "migration_name" VARCHAR(255) NOT NULL,
      "logs" TEXT,
      "rolled_back_at" TIMESTAMPTZ,
      "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
      "applied_steps_count" INTEGER NOT NULL DEFAULT 0
    )`);

    const { rows } = await client.query(
      `SELECT migration_name, checksum FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`
    );
    const applied = new Map(rows.map((r) => [r.migration_name, r.checksum]));

    const names = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(path.join(MIGRATIONS_DIR, d.name, "migration.sql")))
      .map((d) => d.name)
      .sort();

    let count = 0;
    for (const name of names) {
      const sql = readFileSync(path.join(MIGRATIONS_DIR, name, "migration.sql"));
      const checksum = createHash("sha256").update(sql).digest("hex");
      if (applied.has(name)) {
        if (applied.get(name) !== checksum) {
          console.warn(`! ${name} was changed after it was applied (checksum differs). Leaving it alone.`);
        }
        continue;
      }
      process.stdout.write(`Applying ${name}… `);
      const startedAt = new Date();
      await client.query("BEGIN");
      try {
        await client.query(sql.toString("utf8"));
        await client.query(
          `INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, started_at, applied_steps_count)
           VALUES ($1, $2, now(), $3, $4, 1)`,
          [randomUUID(), checksum, name, startedAt]
        );
        await client.query("COMMIT");
        console.log("done");
        count++;
      } catch (error) {
        await client.query("ROLLBACK");
        console.log("failed");
        throw error;
      }
    }
    console.log(count ? `Applied ${count} migration(s).` : "Database is already up to date.");
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exitCode = 1;
});
