import { expect, test } from "@playwright/test";
import { USERS, signIn } from "./support.mjs";

test("signed-out requests to the API are refused", async ({ request }) => {
  for (const url of ["/api/projects", "/api/invoices", "/api/users", "/api/logs", "/api/assistant"]) {
    const res = await request.get(url);
    expect(res.status(), url).toBe(401);
  }
});

test("a team member can't reach admin endpoints or promote themselves", async ({ page }) => {
  await signIn(page, USERS.dev);
  const me = await (await page.request.get("/api/user/profile")).json();
  const myId = me.id ?? me.user?.id;
  expect(myId).toBeTruthy();

  expect((await page.request.get("/api/logs")).status()).toBe(403);
  expect((await page.request.patch(`/api/users/${myId}`, { data: { role: "ADMIN" } })).status()).toBe(403);
  expect((await page.request.post(`/api/users/${myId}/approve`)).status()).toBeGreaterThanOrEqual(400);
  expect((await page.request.put("/api/user/profile", { data: { name: "Dev", role: "ADMIN" } })).status()).toBe(403);
  expect((await page.request.post("/api/vendor-bills", { data: {} })).status()).toBe(403);

  // Still a team member afterwards, in the database and the session.
  const after = await (await page.request.get("/api/user/profile")).json();
  expect(after.role ?? after.user?.role).toBe("TEAM_MEMBER");
  const session = await (await page.request.get("/api/auth/session")).json();
  expect(session.user.role).toBe("TEAM_MEMBER");
});

test("an account waiting for approval gets nothing from the API", async ({ page }) => {
  await signIn(page, USERS.pending);
  expect((await page.request.get("/api/projects")).status()).toBe(403);
  expect((await page.request.get("/api/tasks")).status()).toBe(403);
});
