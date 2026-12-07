import { beforeEach, describe, expect, it, vi } from "vitest";

// A fake Prisma client: every model method is a spy that returns an empty result.
const prisma = vi.hoisted(() => {
  const model = () => ({
    findMany: vi.fn(async () => []),
    findUnique: vi.fn(async () => null),
    count: vi.fn(async () => 0),
    aggregate: vi.fn(async () => ({ _sum: { hours: 0 } })),
  });
  return {
    project: model(),
    task: model(),
    timesheet: model(),
    user: model(),
    customerInvoice: model(),
    vendorBill: model(),
    salesOrder: model(),
    purchaseOrder: model(),
    expense: model(),
  };
});
vi.mock("@/lib/prisma", () => ({ default: prisma }));

const { runAssistantTool } = await import("@/lib/assistant/tools");

const as = (role, id = `${role.toLowerCase()}-1`) => ({ id, role, name: role });
const whereOf = (spy) => spy.mock.calls.at(-1)[0].where;

beforeEach(() => {
  for (const model of Object.values(prisma)) for (const fn of Object.values(model)) fn.mockClear();
});

describe("input checks", () => {
  it("rejects unknown tools", async () => {
    expect(await runAssistantTool("drop_tables", {}, as("ADMIN"))).toMatchObject({ isError: true });
  });

  it("rejects unexpected or malformed input", async () => {
    const extra = await runAssistantTool("list_projects", { status: "IN_PROGRESS", sql: "1=1" }, as("ADMIN"));
    expect(extra.isError).toBe(true);
    const badDate = await runAssistantTool("timesheet_summary", { from: "last week" }, as("ADMIN"));
    expect(badDate.isError).toBe(true);
    expect(prisma.timesheet.findMany).not.toHaveBeenCalled();
  });
});

describe("row scoping", () => {
  it("shows admins every project", async () => {
    await runAssistantTool("list_projects", {}, as("ADMIN"));
    expect(whereOf(prisma.project.findMany)).toEqual({ AND: [{}, {}] });
  });

  it("limits team members to projects they belong to or have tasks in", async () => {
    const user = as("TEAM_MEMBER", "tm-7");
    await runAssistantTool("list_projects", {}, user);
    const [scope] = whereOf(prisma.project.findMany).AND;
    expect(scope).toEqual({
      OR: [{ members: { some: { userId: "tm-7", isActive: true } } }, { tasks: { some: { assigneeId: "tm-7" } } }],
    });
  });

  it("limits project managers to projects they manage or belong to", async () => {
    await runAssistantTool("list_projects", {}, as("PROJECT_MANAGER", "pm-2"));
    const [scope] = whereOf(prisma.project.findMany).AND;
    expect(scope.OR).toContainEqual({ managerId: "pm-2" });
  });

  it("limits a team member's tasks to their own or their projects'", async () => {
    await runAssistantTool("list_tasks", { overdue_only: true }, as("TEAM_MEMBER", "tm-7"));
    const [scope] = whereOf(prisma.task.findMany).AND;
    expect(scope.OR).toContainEqual({ assigneeId: "tm-7" });
  });

  it("always pins a team member's hours to themselves", async () => {
    await runAssistantTool("timesheet_summary", {}, as("TEAM_MEMBER", "tm-7"));
    expect(whereOf(prisma.timesheet.findMany).userId).toBe("tm-7");
  });
});

describe("refusals", () => {
  it("refuses a team member asking about someone else's hours, without looking them up", async () => {
    const result = await runAssistantTool("timesheet_summary", { person: "Arjun" }, as("TEAM_MEMBER"));
    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/only look up their own/i);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(prisma.timesheet.findMany).not.toHaveBeenCalled();
  });

  it("lets a team member ask about their own hours as 'me'", async () => {
    const result = await runAssistantTool("timesheet_summary", { person: "me" }, as("TEAM_MEMBER", "tm-7"));
    expect(result.isError).toBe(false);
  });

  it("refuses roles without access to vendor bills", async () => {
    for (const role of ["TEAM_MEMBER", "SALES"]) {
      const result = await runAssistantTool("list_vendor_bills", {}, as(role));
      expect(result.isError, role).toBe(true);
    }
    expect(prisma.vendorBill.findMany).not.toHaveBeenCalled();
  });

  it("allows finance to read vendor bills", async () => {
    const result = await runAssistantTool("list_vendor_bills", {}, as("FINANCE"));
    expect(result.isError).toBe(false);
    expect(prisma.vendorBill.findMany).toHaveBeenCalledOnce();
  });

  it("says so when a project is not visible", async () => {
    const result = await runAssistantTool("get_project", { project: "SECRET-01" }, as("TEAM_MEMBER"));
    expect(result).toMatchObject({ isError: true });
    expect(result.text).toMatch(/no project matching/i);
  });

  it("includes profit for roles that can read financials", async () => {
    prisma.project.findMany.mockResolvedValueOnce([
      { name: "Website", code: "WEB-01", status: "IN_PROGRESS", progressPct: 40, budget: 100, totalRevenue: 90, totalCost: 50, manager: null, _count: { tasks: 3 } },
    ]);
    const viewer = await runAssistantTool("list_projects", {}, as("TEAM_MEMBER"));
    // Team members can read financials in the app, so they see the figures too.
    expect(JSON.parse(viewer.text)[0]).toHaveProperty("profit", 40);
  });
});
