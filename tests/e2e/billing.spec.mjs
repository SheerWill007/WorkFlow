import { expect, test } from "@playwright/test";
import { USERS, api, signIn, unique } from "./support.mjs";

test("project → task → hours → invoice → payments → paid", async ({ page }) => {
  await signIn(page, USERS.admin);
  const tag = unique();

  // Set up the work through the API, as the signed-in admin.
  const [customer] = await api(page, "GET", "/api/partners?type=CUSTOMER");
  const project = await api(page, "POST", "/api/projects", { name: `E2E project ${tag}`, code: `E2E-${tag.slice(-5)}`, status: "IN_PROGRESS" });
  const task = await api(page, "POST", "/api/tasks", { projectId: project.id, title: `Build the thing ${tag}`, estimateHours: "8" });
  await api(page, "POST", "/api/timesheets", { taskId: task.id, date: new Date().toISOString().slice(0, 10), hours: 2, billable: true });
  const invoice = await api(page, "POST", "/api/invoices", {
    partnerId: customer.id,
    projectId: project.id,
    lines: [{ description: "Build the thing", quantity: 2, unitPrice: 1500, taxPercent: 18 }],
  });
  expect(invoice.status).toBe("DRAFT");
  expect(Number(invoice.total)).toBe(3540); // totals are computed by the server

  // The rest happens in the app.
  await page.goto(`/dashboard/invoices/${invoice.id}`);
  await expect(page.getByText(invoice.number).first()).toBeVisible();
  await page.getByRole("button", { name: "Send to customer" }).click();
  await expect(page.getByText("Sent", { exact: true }).first()).toBeVisible();

  await recordPayment(page, "1000");
  await expect(page.getByText("Part paid", { exact: true }).first()).toBeVisible();

  await recordPayment(page, "2540");
  await expect(page.getByText("Paid", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Record payment" })).toHaveCount(0);

  const saved = await api(page, "GET", `/api/invoices/${invoice.id}`);
  expect((saved.invoice ?? saved).status).toBe("PAID");

  // The hours logged show up on the project.
  const timesheets = await api(page, "GET", `/api/timesheets?projectId=${project.id}`);
  expect(timesheets.some((t) => t.taskId === task.id && Number(t.hours) === 2)).toBe(true);
});

async function recordPayment(page, amount) {
  await page.getByRole("button", { name: "Record payment" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount (₹)").fill(amount);
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await expect(dialog).toBeHidden();
}
