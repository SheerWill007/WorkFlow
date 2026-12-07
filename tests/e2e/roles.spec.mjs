import { expect, test } from "@playwright/test";
import { USERS, signIn } from "./support.mjs";

const DASHBOARDS = [
  ["admin", USERS.admin, "Comprehensive Admin Panel"],
  ["project manager", USERS.pm, "Project Manager Dashboard"],
  ["team member", USERS.dev, /Welcome back/],
  ["sales", USERS.sales, "Your pipeline, approvals and what customers still owe."],
  ["finance", USERS.finance, "Money owed in and out, and what needs a decision."],
];

for (const [role, email, marker] of DASHBOARDS) {
  test(`${role} signs in and lands on their own dashboard`, async ({ page }) => {
    await signIn(page, email);
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(marker).first()).toBeVisible();
  });
}

test("an account waiting for approval is held at the approval screen", async ({ page }) => {
  await signIn(page, USERS.pending);
  await expect(page).toHaveURL(/\/auth\/pending-approval/);
});

test("a wrong password is refused", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(USERS.dev);
  await page.getByLabel("Password", { exact: true }).fill("Not-the-password-1!");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByText(/invalid|incorrect/i).first()).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});
