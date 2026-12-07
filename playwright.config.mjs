import { defineConfig, devices } from "@playwright/test";
import { OUTBOX_DIR } from "./tests/e2e/support.mjs";

/*
 * End-to-end tests run against a production build with the demo seed data:
 *
 *   npm run build
 *   npm run test:e2e
 *
 * The global setup re-seeds the database first (it wipes it), so point
 * DATABASE_URL at a development or test database, never production.
 * Set E2E_BASE_URL to test a server you started yourself instead.
 * Set PW_CHANNEL=msedge (or chrome) to use an installed browser instead of
 * downloading Playwright's Chromium.
 */

const PORT = Number(process.env.E2E_PORT || 3100);
const baseURL = process.env.E2E_BASE_URL || `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.mjs",
  // The tests share one seeded database, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx next start -p ${PORT}`,
        url: `${baseURL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: { NEXTAUTH_URL: baseURL, EMAIL_OUTBOX_DIR: OUTBOX_DIR },
      },
});
