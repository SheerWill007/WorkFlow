import { z } from "zod";
import prisma from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions.mjs";
import { paidSoFar } from "@/lib/documents";
import { round2, toNumber } from "@/lib/project-metrics.mjs";
import { DAY_MS, dateOnly, monthStartInAppTz, startOfToday, todayInAppTz } from "./time";

/**
 * Read-only tools the assistant can call. Every handler runs as the signed-in
 * person: it receives their database user and only returns what they could see in
 * the app themselves. Results are compact JSON for the model to read.
 */

const LIMIT = 50;
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const today = () => startOfToday();
const money = (n) => round2(toNumber(n));

class ToolDenied extends Error {}

function mustSee(user, resource, action = "read") {
  if (!hasPermission(user.role, resource, action)) {
    throw new ToolDenied(`Your role (${user.role.replace("_", " ").toLowerCase()}) can't see ${resource.replace(/([A-Z])/g, " $1").toLowerCase()} in OneFlow.`);
  }
}

/** Projects this person may see. */
function projectScope(user) {
  if (["ADMIN", "FINANCE", "SALES"].includes(user.role)) return {};
  const member = { members: { some: { userId: user.id, isActive: true } } };
  if (user.role === "PROJECT_MANAGER") return { OR: [{ managerId: user.id }, member] };
  return { OR: [member, { tasks: { some: { assigneeId: user.id } } }] };
}

/** Tasks this person may see. */
function taskScope(user) {
  if (["ADMIN", "FINANCE", "SALES"].includes(user.role)) return {};
  if (user.role === "PROJECT_MANAGER") return { project: projectScope(user) };
  return { OR: [{ assigneeId: user.id }, { project: { members: { some: { userId: user.id, isActive: true } } } }] };
}

/** Find one visible project by id, code or (part of) its name. */
async function resolveProject(user, query) {
  if (!query) return null;
  const q = query.trim();
  const matches = await prisma.project.findMany({
    where: {
      AND: [
        projectScope(user),
        { OR: [{ id: q }, { code: { equals: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] },
      ],
    },
    select: { id: true, name: true, code: true },
    take: 5,
  });
  if (matches.length === 0) throw new ToolDenied(`No project matching "${q}" that you can see.`);
  const exact = matches.find((p) => p.code?.toLowerCase() === q.toLowerCase() || p.name.toLowerCase() === q.toLowerCase());
  if (exact) return exact;
  if (matches.length > 1) {
    throw new ToolDenied(`"${q}" matches several projects: ${matches.map((p) => `${p.name} (${p.code ?? p.id})`).join(", ")}. Ask which one.`);
  }
  return matches[0];
}

/** "me" or part of a name → user id. Team members can only ask about themselves. */
async function resolvePerson(user, query) {
  if (!query) return null;
  if (["me", "my", "myself", "i"].includes(query.trim().toLowerCase())) return user.id;
  if (user.role === "TEAM_MEMBER") throw new ToolDenied("Team members can only look up their own hours and tasks.");
  const people = await prisma.user.findMany({
    where: { name: { contains: query.trim(), mode: "insensitive" } },
    select: { id: true, name: true },
    take: 5,
  });
  if (people.length === 0) throw new ToolDenied(`Nobody called "${query}" in OneFlow.`);
  if (people.length > 1) throw new ToolDenied(`"${query}" matches ${people.map((p) => p.name).join(", ")}. Ask which one.`);
  return people[0].id;
}

function owedOf(doc) {
  return round2(toNumber(doc.total) - paidSoFar(doc.payments));
}

// ---------------------------------------------------------------- handlers

const handlers = {
  get_overview: {
    schema: z.object({}).strict(),
    async run(user) {
      const monthStart = dateOnly(monthStartInAppTz());
      const myTasks = await prisma.task.findMany({
        where: { assigneeId: user.id, status: { not: "DONE" } },
        select: { status: true, deadline: true },
      });
      const hours = await prisma.timesheet.aggregate({ where: { userId: user.id, date: { gte: monthStart } }, _sum: { hours: true } });
      const projects = await prisma.project.findMany({ where: projectScope(user), select: { status: true } });
      const out = {
        you: { name: user.name, role: user.role },
        my_open_tasks: myTasks.length,
        my_overdue_tasks: myTasks.filter((t) => t.deadline && new Date(t.deadline) < today()).length,
        my_blocked_tasks: myTasks.filter((t) => t.status === "BLOCKED").length,
        my_hours_this_month: money(hours._sum.hours),
        projects_visible: projects.length,
        projects_in_progress: projects.filter((p) => p.status === "IN_PROGRESS").length,
      };
      if (hasPermission(user.role, "invoices", "read")) {
        const inv = await prisma.customerInvoice.findMany({ where: { status: { in: ["SENT", "PARTIAL"] } }, select: { total: true, dueDate: true, payments: { select: { amount: true } } } });
        out.receivables = { open_invoices: inv.length, owed_to_us: money(inv.reduce((s, d) => s + owedOf(d), 0)), overdue: money(inv.filter((d) => d.dueDate && new Date(d.dueDate) < today()).reduce((s, d) => s + owedOf(d), 0)) };
      }
      if (hasPermission(user.role, "vendorBills", "read")) {
        const bills = await prisma.vendorBill.findMany({ where: { status: { in: ["CONFIRMED", "PARTIAL"] } }, select: { total: true, dueDate: true, payments: { select: { amount: true } } } });
        out.payables = { open_bills: bills.length, we_owe: money(bills.reduce((s, d) => s + owedOf(d), 0)) };
      }
      if (hasPermission(user.role, "expenses", "approve")) {
        out.expenses_waiting_approval = await prisma.expense.count({ where: { approved: false } });
      }
      if (hasPermission(user.role, "salesOrders", "read")) {
        out.sales_orders_waiting_approval = await prisma.salesOrder.count({ where: { status: { in: ["PENDING_APPROVAL", "APPROVED"] } } });
      }
      return out;
    },
  },

  list_projects: {
    schema: z.object({ status: z.enum(["PLANNED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"]).optional() }).strict(),
    async run(user, input) {
      const showMoney = hasPermission(user.role, "financials", "read");
      const projects = await prisma.project.findMany({
        where: { AND: [projectScope(user), input.status ? { status: input.status } : {}] },
        include: { manager: { select: { name: true } }, _count: { select: { tasks: true } } },
        orderBy: { updatedAt: "desc" },
        take: LIMIT,
      });
      return projects.map((p) => ({
        name: p.name,
        code: p.code,
        status: p.status,
        progress_pct: p.progressPct,
        manager: p.manager?.name ?? null,
        tasks: p._count.tasks,
        start: day(p.startDate),
        end: day(p.endDate),
        ...(showMoney
          ? { budget: money(p.budget), revenue: money(p.totalRevenue), cost: money(p.totalCost), profit: money(toNumber(p.totalRevenue) - toNumber(p.totalCost)) }
          : {}),
      }));
    },
  },

  get_project: {
    schema: z.object({ project: z.string().min(1).max(120) }).strict(),
    async run(user, input) {
      const found = await resolveProject(user, input.project);
      const p = await prisma.project.findUnique({
        where: { id: found.id },
        include: {
          manager: { select: { name: true } },
          members: { where: { isActive: true }, include: { user: { select: { name: true } } } },
          tasks: { select: { title: true, status: true, deadline: true, assignee: { select: { name: true } }, loggedHours: true, estimateHours: true } },
        },
      });
      const byStatus = Object.fromEntries(["NEW", "IN_PROGRESS", "BLOCKED", "DONE"].map((s) => [s, p.tasks.filter((t) => t.status === s).length]));
      const overdue = p.tasks.filter((t) => t.status !== "DONE" && t.deadline && new Date(t.deadline) < today());
      const result = {
        name: p.name,
        code: p.code,
        status: p.status,
        description: p.description,
        progress_pct: p.progressPct,
        manager: p.manager?.name ?? null,
        team: p.members.map((m) => `${m.user.name}${m.role ? ` (${m.role})` : ""}`),
        start: day(p.startDate),
        end: day(p.endDate),
        tasks_by_status: byStatus,
        hours_logged: money(p.tasks.reduce((s, t) => s + toNumber(t.loggedHours), 0)),
        hours_estimated: money(p.tasks.reduce((s, t) => s + toNumber(t.estimateHours), 0)),
        overdue_tasks: overdue.map((t) => ({ title: t.title, deadline: day(t.deadline), assignee: t.assignee?.name ?? null, status: t.status })),
        blocked_tasks: p.tasks.filter((t) => t.status === "BLOCKED").map((t) => ({ title: t.title, assignee: t.assignee?.name ?? null })),
      };
      if (hasPermission(user.role, "financials", "read")) {
        Object.assign(result, {
          budget: money(p.budget),
          revenue: money(p.totalRevenue),
          cost: money(p.totalCost),
          profit: money(toNumber(p.totalRevenue) - toNumber(p.totalCost)),
          note: "Revenue = confirmed sales orders. Cost = confirmed purchase orders + bills without a PO + approved expenses + hours × rate.",
        });
      }
      return result;
    },
  },

  list_tasks: {
    schema: z
      .object({
        project: z.string().max(120).optional(),
        status: z.enum(["NEW", "IN_PROGRESS", "BLOCKED", "DONE"]).optional(),
        assignee: z.string().max(80).optional(),
        overdue_only: z.boolean().optional(),
        limit: z.number().int().min(1).max(LIMIT).optional(),
      })
      .strict(),
    async run(user, input) {
      const where = { AND: [taskScope(user)] };
      if (input.project) where.AND.push({ projectId: (await resolveProject(user, input.project)).id });
      if (input.status) where.AND.push({ status: input.status });
      if (input.assignee) where.AND.push({ assigneeId: await resolvePerson(user, input.assignee) });
      if (input.overdue_only) where.AND.push({ status: { not: "DONE" }, deadline: { lt: today() } });
      const tasks = await prisma.task.findMany({
        where,
        include: { project: { select: { name: true, code: true } }, assignee: { select: { name: true } } },
        orderBy: [{ deadline: "asc" }],
        take: input.limit ?? 20,
      });
      return tasks.map((t) => ({
        title: t.title,
        project: t.project.code ?? t.project.name,
        status: t.status,
        priority: t.priority,
        assignee: t.assignee?.name ?? null,
        deadline: day(t.deadline),
        overdue: Boolean(t.deadline && t.status !== "DONE" && new Date(t.deadline) < today()),
        hours_logged: money(t.loggedHours),
        hours_estimated: t.estimateHours ? money(t.estimateHours) : null,
      }));
    },
  },

  timesheet_summary: {
    schema: z
      .object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        project: z.string().max(120).optional(),
        person: z.string().max(80).optional(),
      })
      .strict(),
    async run(user, input) {
      mustSee(user, "timesheets");
      const from = dateOnly(input.from ?? monthStartInAppTz());
      const to = new Date(dateOnly(input.to ?? todayInAppTz()).getTime() + DAY_MS);
      const where = { date: { gte: from, lt: to } };
      // resolvePerson refuses when a team member asks about someone else.
      const personId = input.person ? await resolvePerson(user, input.person) : null;
      if (user.role === "TEAM_MEMBER") where.userId = user.id;
      else if (personId) where.userId = personId;
      if (input.project) where.task = { projectId: (await resolveProject(user, input.project)).id };
      const rows = await prisma.timesheet.findMany({
        where,
        select: { hours: true, isBillable: true, user: { select: { name: true } }, task: { select: { project: { select: { name: true, code: true } } } } },
      });
      const group = (key) => {
        const map = new Map();
        for (const r of rows) {
          const k = key(r);
          const g = map.get(k) ?? { hours: 0, billable_hours: 0 };
          g.hours += toNumber(r.hours);
          if (r.isBillable) g.billable_hours += toNumber(r.hours);
          map.set(k, g);
        }
        return [...map.entries()].map(([name, g]) => ({ name, hours: money(g.hours), billable_hours: money(g.billable_hours) }));
      };
      return {
        from: day(from),
        to: day(new Date(to.getTime() - 1)),
        total_hours: money(rows.reduce((s, r) => s + toNumber(r.hours), 0)),
        billable_hours: money(rows.filter((r) => r.isBillable).reduce((s, r) => s + toNumber(r.hours), 0)),
        by_project: group((r) => r.task.project.code ?? r.task.project.name),
        by_person: group((r) => r.user.name),
      };
    },
  },

  list_invoices: {
    schema: z
      .object({
        status: z.enum(["DRAFT", "SENT", "PARTIAL", "PAID", "CANCELLED"]).optional(),
        unpaid_only: z.boolean().optional(),
        overdue_only: z.boolean().optional(),
        customer: z.string().max(120).optional(),
        project: z.string().max(120).optional(),
      })
      .strict(),
    async run(user, input) {
      mustSee(user, "invoices");
      const where = {};
      if (input.status) where.status = input.status;
      if (input.unpaid_only || input.overdue_only) where.status = { in: ["SENT", "PARTIAL"] };
      if (input.overdue_only) where.dueDate = { lt: today() };
      if (input.customer) where.partner = { name: { contains: input.customer, mode: "insensitive" } };
      if (input.project) where.projectId = (await resolveProject(user, input.project)).id;
      const docs = await prisma.customerInvoice.findMany({
        where,
        include: { partner: { select: { name: true } }, project: { select: { code: true, name: true } }, payments: { select: { amount: true } } },
        orderBy: { date: "desc" },
        take: LIMIT,
      });
      return docs.map((d) => ({
        number: d.number,
        customer: d.partner?.name ?? null,
        project: d.project?.code ?? d.project?.name ?? null,
        status: d.status,
        date: day(d.date),
        due: day(d.dueDate),
        total: money(d.total),
        still_owed: ["SENT", "PARTIAL"].includes(d.status) ? owedOf(d) : 0,
        overdue: Boolean(["SENT", "PARTIAL"].includes(d.status) && d.dueDate && new Date(d.dueDate) < today()),
      }));
    },
  },

  list_vendor_bills: {
    schema: z
      .object({
        status: z.enum(["DRAFT", "CONFIRMED", "PARTIAL", "PAID", "CANCELLED"]).optional(),
        unpaid_only: z.boolean().optional(),
        overdue_only: z.boolean().optional(),
        vendor: z.string().max(120).optional(),
        project: z.string().max(120).optional(),
      })
      .strict(),
    async run(user, input) {
      mustSee(user, "vendorBills");
      const where = {};
      if (input.status) where.status = input.status;
      if (input.unpaid_only || input.overdue_only) where.status = { in: ["CONFIRMED", "PARTIAL"] };
      if (input.overdue_only) where.dueDate = { lt: today() };
      if (input.vendor) where.partner = { name: { contains: input.vendor, mode: "insensitive" } };
      if (input.project) where.projectId = (await resolveProject(user, input.project)).id;
      const docs = await prisma.vendorBill.findMany({
        where,
        include: { partner: { select: { name: true } }, project: { select: { code: true, name: true } }, purchaseOrder: { select: { number: true } }, payments: { select: { amount: true } } },
        orderBy: { date: "desc" },
        take: LIMIT,
      });
      return docs.map((d) => ({
        number: d.number,
        vendor: d.partner?.name ?? null,
        project: d.project?.code ?? d.project?.name ?? null,
        purchase_order: d.purchaseOrder?.number ?? null,
        status: d.status,
        date: day(d.date),
        due: day(d.dueDate),
        total: money(d.total),
        still_owed: ["CONFIRMED", "PARTIAL"].includes(d.status) ? owedOf(d) : 0,
        overdue: Boolean(["CONFIRMED", "PARTIAL"].includes(d.status) && d.dueDate && new Date(d.dueDate) < today()),
      }));
    },
  },

  list_orders: {
    schema: z
      .object({
        kind: z.enum(["sales", "purchase"]),
        status: z.enum(["DRAFT", "PENDING_APPROVAL", "APPROVED", "CONFIRMED", "CANCELLED", "DONE"]).optional(),
        partner: z.string().max(120).optional(),
        project: z.string().max(120).optional(),
      })
      .strict(),
    async run(user, input) {
      const sales = input.kind === "sales";
      mustSee(user, sales ? "salesOrders" : "purchaseOrders");
      const where = {};
      if (input.status) where.status = input.status;
      if (input.partner) where.partner = { name: { contains: input.partner, mode: "insensitive" } };
      if (input.project) where.projectId = (await resolveProject(user, input.project)).id;
      const model = sales ? prisma.salesOrder : prisma.purchaseOrder;
      const docs = await model.findMany({
        where,
        include: {
          partner: { select: { name: true } },
          project: { select: { code: true, name: true } },
          requestedBy: { select: { name: true } },
          approvedBy: { select: { name: true } },
        },
        orderBy: { date: "desc" },
        take: LIMIT,
      });
      return docs.map((d) => ({
        number: d.number,
        [sales ? "customer" : "vendor"]: d.partner?.name ?? null,
        project: d.project?.code ?? d.project?.name ?? null,
        status: d.status,
        date: day(d.date),
        total: money(d.total),
        requested_by: d.requestedBy?.name ?? null,
        approved_by: d.approvedBy?.name ?? null,
      }));
    },
  },

  list_expenses: {
    schema: z.object({ approved: z.boolean().optional(), project: z.string().max(120).optional() }).strict(),
    async run(user, input) {
      mustSee(user, "expenses");
      const where = {};
      if (user.role === "TEAM_MEMBER") where.createdById = user.id;
      if (input.approved !== undefined) where.approved = input.approved;
      if (input.project) where.projectId = (await resolveProject(user, input.project)).id;
      const rows = await prisma.expense.findMany({
        where,
        include: { project: { select: { code: true, name: true } }, createdBy: { select: { name: true } } },
        orderBy: { date: "desc" },
        take: LIMIT,
      });
      return rows.map((e) => ({
        description: e.description,
        amount: money(e.amount),
        date: day(e.date),
        project: e.project?.code ?? e.project?.name ?? null,
        filed_by: e.createdBy?.name ?? null,
        approved: e.approved,
        billable: e.billable,
      }));
    },
  },
};

/**
 * Run one tool call for this user.
 * @returns {{ text: string, isError: boolean }}
 */
export async function runAssistantTool(name, rawInput, user) {
  const handler = handlers[name];
  if (!handler) return { text: `Unknown tool "${name}".`, isError: true };
  const parsed = handler.schema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return { text: `Invalid input for ${name}: ${parsed.error.issues.map((i) => `${i.path.join(".") || "input"} ${i.message}`).join("; ")}`, isError: true };
  }
  try {
    const result = await handler.run(user, parsed.data);
    const text = JSON.stringify(result);
    return { text: text.length > 60000 ? `${text.slice(0, 60000)}… (truncated: ask a narrower question)` : text, isError: false };
  } catch (error) {
    if (error instanceof ToolDenied) return { text: error.message, isError: true };
    console.error(`[assistant] tool ${name} failed:`, error);
    return { text: `The ${name} lookup failed. Try again or ask differently.`, isError: true };
  }
}

/** Short, friendly label for the UI while a tool runs. */
export const TOOL_LABELS = {
  get_overview: "Checking your overview",
  list_projects: "Looking at projects",
  get_project: "Opening the project",
  list_tasks: "Looking through tasks",
  timesheet_summary: "Adding up hours",
  list_invoices: "Checking invoices",
  list_vendor_bills: "Checking vendor bills",
  list_orders: "Looking at orders",
  list_expenses: "Checking expenses",
};
