/**
 * Vercel's build: check the environment, apply database migrations, build Next.js.
 *
 *   npm run vercel-build
 *
 * Stops early with a plain list of what to set in
 * Vercel → Project → Settings → Environment Variables, instead of a Prisma error.
 */
import { spawnSync } from "node:child_process";
import { applyEnvFallbacks, urlOptions } from "../lib/env-fallbacks.mjs";

const env = applyEnvFallbacks({ ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: "1" });
// Vercel's build image sets an npm option ("cache-dir") that current npm no longer
// knows; passing it on makes every npx call below print the same warning.
for (const name of Object.keys(env)) if (name.toLowerCase() === "npm_config_cache_dir") delete env[name];

const REQUIRED = {
  DATABASE_URL: "Postgres connection string (Neon: the pooled URL)",
  DIRECT_URL: "Direct, non-pooled connection string used for migrations (or DATABASE_URL_UNPOOLED from the Neon integration)",
  NEXTAUTH_SECRET: "Random secret for sign-in sessions: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\"",
};
const RECOMMENDED = {
  NEXTAUTH_URL: "Public URL of the site, e.g. https://your-app.vercel.app (filled in automatically on production)",
  BLOB_READ_WRITE_TOKEN: "Vercel Blob store, needed for task attachments and cover images",
  ANTHROPIC_API_KEY: "Needed for the AI assistant (with ASSISTANT_AGENT_ID and ASSISTANT_ENVIRONMENT_ID)",
};

const missing = Object.keys(REQUIRED).filter((name) => !env[name]);
if (missing.length) {
  console.error("\nOneFlow can't build: these environment variables are not set for this deployment:\n");
  for (const name of missing) console.error(`  ${name.padEnd(16)} ${REQUIRED[name]}`);
  console.error("\nAdd them in Vercel → Project → Settings → Environment Variables, then redeploy.\n");
  process.exit(1);
}
const off = Object.entries(RECOMMENDED).filter(([name]) => !env[name]);
if (off.length) console.log(`Optional settings not set (those features stay off): ${off.map(([name]) => name).join(", ")}`);

function run(command, args, onFail) {
  console.log(`\n> ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, { stdio: "inherit", env, shell: process.platform === "win32" });
  if (result.status !== 0) {
    onFail?.();
    process.exit(result.status ?? 1);
  }
}

// Shown only when migrations fail: the options part of each URL (never the password).
const describeUrls = () =>
  console.error(`\nDatabase URL options after clean-up: DATABASE_URL ${urlOptions(env.DATABASE_URL)}, DIRECT_URL ${urlOptions(env.DIRECT_URL)}`);

run("npx", ["prisma", "generate", "--no-hints"]);
run("npx", ["prisma", "migrate", "deploy"], describeUrls);
run("npx", ["next", "build", "--webpack"]);
