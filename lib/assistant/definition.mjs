/**
 * The OneFlow assistant, as configured on Claude Managed Agents.
 *
 * This file is the source of truth: `npm run assistant:setup` creates the agent
 * from it (or updates it when it changes). The tools are custom tools: Claude asks
 * for them, and OneFlow's own server runs them with the signed-in person's
 * permissions (lib/assistant/tools.js), so the agent only ever sees what that
 * person is allowed to see. There are no built-in tools: no web access, no code.
 */

export const ASSISTANT_NAME = "OneFlow Assistant";

// Chat over the user's own data: thorough enough at medium effort.
export const ASSISTANT_MODEL = { id: "claude-opus-5-5", effort: "medium" };

export const ASSISTANT_SYSTEM = `You are the assistant inside OneFlow, a project management and billing app used by a small company in India.
People ask you about their projects, tasks, hours, expenses, sales orders, purchase orders, customer invoices and vendor bills.

How to work:
- Answer from OneFlow's data. Use the tools to look things up; never guess or invent numbers, names, dates or statuses.
- The tools only return what the person you're talking to is allowed to see. If a tool says something is not available to them, tell them plainly instead of working around it.
- Money is in Indian rupees. Write amounts like ₹1,23,450 (Indian digit grouping), and say "lakh" only if the person does.
- Lead with the answer in a sentence or two, then the details. Use a short table when you list several items, and keep it to the columns that answer the question.
- When something needs action (overdue invoices, blocked tasks, approvals waiting), say so and say who or what is involved.
- You can read data but not change it. If someone asks you to create, edit, approve or delete something, tell them where in OneFlow to do it.
- A system message tells you today's date and who you're talking to; use them for "today", "this week", "overdue" and "my".`;

const STATUS_PROJECT = ["PLANNED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"];
const STATUS_TASK = ["NEW", "IN_PROGRESS", "BLOCKED", "DONE"];

/** Custom tool definitions (JSON Schema). Handlers with the same names live in lib/assistant/tools.js. */
export const ASSISTANT_TOOLS = [
  {
    type: "custom",
    name: "get_overview",
    description:
      "Headline numbers for the person asking, matched to their role: their open and overdue tasks, hours this month, projects, and (when they can see money) receivables, payables, approvals waiting and profit. Good first call for broad questions like 'how are things?'.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    type: "custom",
    name: "list_projects",
    description: "Projects the person can see, with status, progress, dates, budget and (if allowed) revenue, cost and profit.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", enum: STATUS_PROJECT, description: "Only projects with this status." },
      },
      additionalProperties: false,
    },
  },
  {
    type: "custom",
    name: "get_project",
    description:
      "One project in detail: manager, team, task counts by status, overdue and blocked tasks, hours logged and (if allowed) money. Find it by name, code (e.g. WEB-01) or id.",
    input_schema: {
      type: "object",
      properties: { project: { type: "string", description: "Project name, code or id. Partial names work." } },
      required: ["project"],
      additionalProperties: false,
    },
  },
  {
    type: "custom",
    name: "list_tasks",
    description: "Tasks the person can see, newest deadline first. Filter by project, status, assignee or overdue.",
    input_schema: {
      type: "object",
      properties: {
        project: { type: "string", description: "Project name, code or id." },
        status: { type: "string", enum: STATUS_TASK },
        assignee: { type: "string", description: '"me" for the person asking, or part of someone\'s name.' },
        overdue_only: { type: "boolean", description: "Only tasks past their deadline that aren't done." },
        limit: { type: "integer", minimum: 1, maximum: 50, description: "Default 20." },
      },
      additionalProperties: false,
    },
  },
  {
    type: "custom",
    name: "timesheet_summary",
    description: "Hours logged between two dates, split by project and by person, with billable hours. Team members only see their own hours.",
    input_schema: {
      type: "object",
      properties: {
        from: { type: "string", description: "Start date, YYYY-MM-DD. Default: first day of this month." },
        to: { type: "string", description: "End date, YYYY-MM-DD, inclusive. Default: today." },
        project: { type: "string", description: "Project name, code or id." },
        person: { type: "string", description: '"me" or part of someone\'s name.' },
      },
      additionalProperties: false,
    },
  },
  {
    type: "custom",
    name: "list_invoices",
    description: "Customer invoices with amount, amount still owed, due date and status.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["DRAFT", "SENT", "PARTIAL", "PAID", "CANCELLED"] },
        unpaid_only: { type: "boolean", description: "Only invoices that still have money owed." },
        overdue_only: { type: "boolean", description: "Only unpaid invoices past their due date." },
        customer: { type: "string", description: "Part of the customer's name." },
        project: { type: "string", description: "Project name, code or id." },
      },
      additionalProperties: false,
    },
  },
  {
    type: "custom",
    name: "list_vendor_bills",
    description: "Vendor bills (what the company owes suppliers) with amount, amount still owed, due date and status.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["DRAFT", "CONFIRMED", "PARTIAL", "PAID", "CANCELLED"] },
        unpaid_only: { type: "boolean" },
        overdue_only: { type: "boolean" },
        vendor: { type: "string", description: "Part of the vendor's name." },
        project: { type: "string", description: "Project name, code or id." },
      },
      additionalProperties: false,
    },
  },
  {
    type: "custom",
    name: "list_orders",
    description: "Sales orders (what customers buy) or purchase orders (what the company buys), with status and totals.",
    input_schema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["sales", "purchase"] },
        status: { type: "string", enum: ["DRAFT", "PENDING_APPROVAL", "APPROVED", "CONFIRMED", "CANCELLED", "DONE"] },
        partner: { type: "string", description: "Part of the customer's or vendor's name." },
        project: { type: "string", description: "Project name, code or id." },
      },
      required: ["kind"],
      additionalProperties: false,
    },
  },
  {
    type: "custom",
    name: "list_expenses",
    description: "Expenses with amount, project, who filed them and whether they're approved. Team members only see their own.",
    input_schema: {
      type: "object",
      properties: {
        approved: { type: "boolean", description: "true for approved only, false for waiting only." },
        project: { type: "string", description: "Project name, code or id." },
      },
      additionalProperties: false,
    },
  },
];

export const ASSISTANT_TOOL_NAMES = ASSISTANT_TOOLS.map((t) => t.name);

/** The full agent body sent to the API. */
export function agentBody() {
  return {
    name: ASSISTANT_NAME,
    description: "Answers questions about OneFlow projects, tasks, hours and money, read-only.",
    model: ASSISTANT_MODEL,
    system: ASSISTANT_SYSTEM,
    tools: ASSISTANT_TOOLS,
    metadata: { app: "oneflow" },
  };
}
