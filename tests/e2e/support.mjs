import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect } from "@playwright/test";

/** Where the app writes emails during end-to-end runs (see EMAIL_OUTBOX_DIR in lib/email.js). */
export const OUTBOX_DIR = path.resolve("test-results", "outbox");

/** Password of every seeded demo account (prisma/seed.mjs). */
export const DEMO_PASSWORD = "OneFlow@2026";

export const USERS = {
  admin: "admin@oneflow.test",
  pm: "pm@oneflow.test",
  dev: "dev@oneflow.test",
  design: "design@oneflow.test",
  sales: "sales@oneflow.test",
  finance: "finance@oneflow.test",
  pending: "pending@oneflow.test",
};

/** Sign in through the login form and wait for the app to load. */
export async function signIn(page, email, password = DEMO_PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await page.waitForURL(/\/(dashboard|auth)/);
}

/** JSON request as the signed-in user (shares the page's cookies). Fails the test on an error status. */
export async function api(page, method, url, data) {
  const res = await page.request.fetch(url, { method, data });
  const body = await res.json().catch(() => null);
  expect(res.ok(), `${method} ${url} → ${res.status()} ${JSON.stringify(body)}`).toBe(true);
  return body;
}

/** The newest email sent to `to`, waiting for it to arrive. */
export async function latestEmail(to, { subject } = {}) {
  let found = null;
  await expect
    .poll(
      () => {
        let files = [];
        try {
          files = readdirSync(OUTBOX_DIR).filter((f) => f.endsWith(".json")).sort();
        } catch {
          return null;
        }
        for (const file of files.reverse()) {
          const mail = JSON.parse(readFileSync(path.join(OUTBOX_DIR, file), "utf8"));
          if (mail.to === to && (!subject || mail.subject.includes(subject))) {
            found = mail;
            return mail;
          }
        }
        return null;
      },
      { message: `email to ${to}`, timeout: 20_000 }
    )
    .not.toBeNull();
  return found;
}

/** A short unique suffix so repeated runs don't collide on unique numbers. */
export const unique = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`.toUpperCase();
