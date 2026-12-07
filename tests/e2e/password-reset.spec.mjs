import { expect, test } from "@playwright/test";
import { DEMO_PASSWORD, USERS, latestEmail, signIn } from "./support.mjs";

const NEW_PASSWORD = "Fresh!Start42";

test("forgot password → email link → new password → sign in", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(USERS.design);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("Check your email")).toBeVisible();

  const mail = await latestEmail(USERS.design, { subject: "Reset" });
  const link = mail.text.match(/https?:\/\/\S+\/reset-password\?token=\S+/)?.[0];
  expect(link, "reset link in the email").toBeTruthy();

  await page.goto(link);
  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Confirm new password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL(/\/login/);

  // The link only works once.
  const token = new URL(link).searchParams.get("token");
  const reuse = await page.request.post("/api/auth/reset-password", { data: { token, password: "Another!Pass42" } });
  expect(reuse.status()).toBe(400);

  // The old password no longer works; the new one does.
  await page.getByLabel("Email").fill(USERS.design);
  await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByText(/invalid|incorrect/i).first()).toBeVisible();

  await signIn(page, USERS.design, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/dashboard/);
});
