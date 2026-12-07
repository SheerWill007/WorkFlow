import { expect, test } from "@playwright/test";
import { USERS, api, signIn, unique } from "./support.mjs";

test("purchase order → vendor bill → payment → paid, with no overpaying", async ({ page }) => {
  await signIn(page, USERS.finance);
  const tag = unique();

  const [vendor] = await api(page, "GET", "/api/partners?type=VENDOR");
  const po = await api(page, "POST", "/api/purchase-orders", {
    number: `PO-E2E-${tag}`,
    partnerId: vendor.id,
    status: "CONFIRMED",
    lines: [{ description: "Cloud servers", quantity: 1, unitPrice: 20000, taxPercent: 18 }],
  });
  expect(Number(po.total)).toBe(23600);

  const bill = await api(page, "POST", "/api/vendor-bills", { purchaseOrderId: po.id, confirm: true });
  expect(bill.status).toBe("CONFIRMED");
  expect(Number(bill.total)).toBe(23600); // lines copied from the purchase order

  await page.goto(`/dashboard/vendor-bills/${bill.id}`);
  await expect(page.getByText("To pay", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Record payment" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Amount (₹)")).toHaveValue(/23600/); // prefilled with what's owed
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Paid", { exact: true }).first()).toBeVisible();

  const overpay = await page.request.post("/api/payments", { data: { vendorBillId: bill.id, amount: 1 } });
  expect(overpay.status()).toBe(400);
});
