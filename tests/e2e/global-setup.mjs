import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { OUTBOX_DIR } from "./support.mjs";

/**
 * Start every run from the same demo data and an empty outbox.
 * The seed script itself refuses to wipe a database that holds real (non-demo) users.
 * Set E2E_SEED=0 to skip re-seeding.
 */
export default function globalSetup() {
  rmSync(OUTBOX_DIR, { recursive: true, force: true });
  if (process.env.E2E_SEED === "0") return;
  execFileSync(process.execPath, ["--env-file-if-exists=.env", "prisma/seed.mjs"], { stdio: "inherit" });
}
