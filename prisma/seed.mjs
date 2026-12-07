/**
 * Demo data for local development.
 *
 *   npm run db:seed
 *
 * Wipes every table and recreates a small, consistent company:
 * one user per role, customers and vendors, three projects with tasks,
 * timesheets, expenses, sales/purchase orders, invoices, vendor bills and payments.
 *
 * Demo sign-in (local development only):
 *   password for every demo account: OneFlow@2026
 *   admin@oneflow.test      Admin
 *   pm@oneflow.test         Project Manager
 *   dev@oneflow.test        Team Member
 *   design@oneflow.test     Team Member
 *   sales@oneflow.test      Sales
 *   finance@oneflow.test    Finance
 *   pending@oneflow.test    Team Member waiting for approval
 *
 * Safety: refuses to run in production, or when the database holds any user
 * outside the @oneflow.test demo domain, unless you pass --force.
 */
import { createPrismaClient } from "../lib/prisma-client.mjs";
import bcrypt from "bcryptjs";
import {
  computeDocumentTotals,
  computeProgress,
  computeProjectFinancials,
} from "../lib/project-metrics.mjs";

const prisma = createPrismaClient();
const DEMO_DOMAIN = "@oneflow.test";
const DEMO_PASSWORD = "OneFlow@2026";
const force = process.argv.includes("--force");

const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (n) => new Date(Date.now() + n * DAY);

async function guard() {
  if (process.env.NODE_ENV === "production" && !force) {
    throw new Error("Refusing to seed demo data with NODE_ENV=production. Use scripts/create-admin.mjs for production.");
  }
  const realUsers = await prisma.user.count({ where: { NOT: { email: { endsWith: DEMO_DOMAIN } } } });
  if (realUsers > 0 && !force) {
    throw new Error(
      `This database has ${realUsers} non-demo user(s). Seeding would delete their data. Re-run with --force if you really mean it.`
    );
  }
}

async function wipe() {
  // Children before parents.
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.assistantConversation.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.invoiceLine.deleteMany(),
    prisma.customerInvoice.deleteMany(),
    prisma.vendorBillLine.deleteMany(),
    prisma.vendorBill.deleteMany(),
    prisma.purchaseOrderActivity.deleteMany(),
    prisma.purchaseOrderLine.deleteMany(),
    prisma.purchaseOrder.deleteMany(),
    prisma.salesOrderLine.deleteMany(),
    prisma.salesOrder.deleteMany(),
    prisma.timesheet.deleteMany(),
    prisma.attachment.deleteMany(),
    prisma.taskComment.deleteMany(),
    prisma.task.deleteMany(),
    prisma.expense.deleteMany(),
    prisma.projectMember.deleteMany(),
    prisma.projectManager.deleteMany(),
    prisma.project.deleteMany(),
    prisma.product.deleteMany(),
    prisma.partner.deleteMany(),
    prisma.account.deleteMany(),
    prisma.session.deleteMany(),
    prisma.verificationToken.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

async function createUsers() {
  const password = await bcrypt.hash(DEMO_PASSWORD, 10);
  const approvedAt = daysFromNow(-60);
  const people = [
    { key: "admin", email: "admin@oneflow.test", name: "Aarav Mehta", role: "ADMIN", hourlyRate: null },
    { key: "pm", email: "pm@oneflow.test", name: "Priya Sharma", role: "PROJECT_MANAGER", hourlyRate: 1800 },
    { key: "dev", email: "dev@oneflow.test", name: "Rohan Iyer", role: "TEAM_MEMBER", hourlyRate: 1200 },
    { key: "design", email: "design@oneflow.test", name: "Ananya Rao", role: "TEAM_MEMBER", hourlyRate: 1100 },
    { key: "sales", email: "sales@oneflow.test", name: "Kabir Singh", role: "SALES", hourlyRate: null },
    { key: "finance", email: "finance@oneflow.test", name: "Meera Nair", role: "FINANCE", hourlyRate: null },
    { key: "pending", email: "pending@oneflow.test", name: "Vikram Das", role: "TEAM_MEMBER", hourlyRate: 1000, pending: true },
  ];
  const users = {};
  for (const p of people) {
    users[p.key] = await prisma.user.create({
      data: {
        email: p.email,
        name: p.name,
        role: p.role,
        password,
        hourlyRate: p.hourlyRate,
        isApproved: !p.pending,
        approvedAt: p.pending ? null : approvedAt,
        emailVerified: p.pending ? null : approvedAt,
      },
    });
  }
  // The admin approved everyone else.
  await prisma.user.updateMany({
    where: { isApproved: true, NOT: { id: users.admin.id } },
    data: { approvedBy: users.admin.id },
  });
  return users;
}

async function createPartners() {
  const rows = [
    { key: "northwind", name: "Northwind Retail Pvt Ltd", type: "CUSTOMER", contactName: "Neha Kapoor", email: "neha.kapoor@northwind.example", phone: "+91 98200 11001", address: "Lower Parel, Mumbai" },
    { key: "bluepeak", name: "Bluepeak Hospitality", type: "CUSTOMER", contactName: "Arjun Menon", email: "arjun@bluepeak.example", phone: "+91 98450 22002", address: "Indiranagar, Bengaluru" },
    { key: "sundaram", name: "Sundaram Logistics", type: "CUSTOMER", contactName: "Lakshmi Sundaram", email: "lakshmi@sundaram.example", phone: "+91 98410 33003", address: "Guindy, Chennai" },
    { key: "pixelforge", name: "PixelForge Studios", type: "VENDOR", contactName: "Dev Malhotra", email: "dev@pixelforge.example", phone: "+91 98110 44004", address: "Hauz Khas, New Delhi" },
    { key: "cloudnine", name: "CloudNine Hosting", type: "VENDOR", contactName: "Sana Qureshi", email: "billing@cloudnine.example", phone: "+91 98670 55005", address: "HITEC City, Hyderabad" },
    { key: "shreeprint", name: "Shree Print & Signage", type: "VENDOR", contactName: "Mahesh Patil", email: "orders@shreeprint.example", phone: "+91 98220 66006", address: "Kothrud, Pune" },
    { key: "orbit", name: "Orbit Analytics LLP", type: "BOTH", contactName: "Isha Bose", email: "isha@orbitanalytics.example", phone: "+91 98300 77007", address: "Salt Lake, Kolkata" },
  ];
  const partners = {};
  for (const { key, ...data } of rows) partners[key] = await prisma.partner.create({ data });
  return partners;
}

async function createProducts() {
  const rows = [
    { key: "design", name: "UX/UI design", sku: "SVC-DES", unit: "hour", salesPrice: 2500, costPrice: 1100, taxPercent: 18, description: "Interface and experience design" },
    { key: "dev", name: "Web development", sku: "SVC-DEV", unit: "hour", salesPrice: 3000, costPrice: 1200, taxPercent: 18, description: "Front-end and back-end development" },
    { key: "pm", name: "Project management", sku: "SVC-PM", unit: "hour", salesPrice: 3500, costPrice: 1800, taxPercent: 18, description: "Planning, coordination and reporting" },
    { key: "hosting", name: "Cloud hosting", sku: "SVC-HOST", unit: "month", salesPrice: 6000, costPrice: 4200, taxPercent: 18, description: "Managed hosting and monitoring" },
    { key: "photo", name: "Product photography", sku: "SVC-PHOTO", unit: "day", salesPrice: 25000, costPrice: 18000, taxPercent: 18, description: "Studio photography day rate" },
    { key: "print", name: "Print collateral", sku: "GDS-PRINT", unit: "batch", salesPrice: 40000, costPrice: 28000, taxPercent: 12, description: "Brochures, cards and signage" },
  ];
  const products = {};
  for (const { key, ...data } of rows) products[key] = await prisma.product.create({ data });
  return products;
}

async function createProjects(users, partners) {
  const defs = [
    {
      key: "web", name: "Website Relaunch", code: "WEB-01", status: "IN_PROGRESS", budget: 480000,
      description: `Redesign and rebuild ${partners.northwind.name}'s online store, including a new checkout.`,
      startDate: daysFromNow(-60), endDate: daysFromNow(55),
      members: [{ user: users.dev, role: "Developer" }, { user: users.design, role: "Designer" }],
    },
    {
      key: "mobile", name: "Mobile Onboarding", code: "MOB-02", status: "PLANNED", budget: 210000,
      description: `New-guest onboarding flow for ${partners.bluepeak.name}'s booking app.`,
      startDate: daysFromNow(10), endDate: daysFromNow(115),
      members: [{ user: users.dev, role: "Developer" }, { user: users.design, role: "Designer" }],
    },
    {
      key: "audit", name: "Annual Brand Audit", code: "AUD-03", status: "ON_HOLD", budget: 150000,
      description: `Review of ${partners.sundaram.name}'s brand assets and stakeholder interviews.`,
      startDate: daysFromNow(-35), endDate: daysFromNow(40),
      members: [{ user: users.design, role: "Designer" }],
    },
  ];
  const projects = {};
  for (const d of defs) {
    projects[d.key] = await prisma.project.create({
      data: {
        name: d.name, code: d.code, description: d.description, status: d.status, budget: d.budget,
        startDate: d.startDate, endDate: d.endDate,
        managerId: users.pm.id,
        managers: { create: [{ managerId: users.pm.id }] },
        members: { create: d.members.map((m) => ({ userId: m.user.id, role: m.role })) },
      },
    });
  }
  return projects;
}

async function createTasks(users, projects) {
  const defs = [
    // Website Relaunch
    ["t1", "web", "Kickoff & discovery workshop", "dev", "DONE", "MEDIUM", -50, 8],
    ["t2", "web", "Sitemap & information architecture", "design", "DONE", "HIGH", -40, 12],
    ["t3", "web", "Moodboard & visual direction", "design", "DONE", "MEDIUM", -30, 16],
    ["t4", "web", "Wireframes v2", "design", "IN_PROGRESS", "HIGH", 4, 20],
    ["t5", "web", "Checkout flow", "dev", "IN_PROGRESS", "CRITICAL", -2, 24],
    ["t6", "web", "API authentication", "dev", "IN_PROGRESS", "HIGH", 12, 16],
    ["t7", "web", "Payment gateway keys", "dev", "BLOCKED", "CRITICAL", 2, 4, "Waiting for Northwind to share the production gateway keys."],
    ["t8", "web", "Homepage copy review", "design", "NEW", "MEDIUM", 14, 6],
    ["t9", "web", "Performance pass", "dev", "NEW", "MEDIUM", 35, 10],
    ["t10", "web", "Launch checklist", "pm", "NEW", "HIGH", 50, 6],
    // Mobile Onboarding
    ["t11", "mobile", "Onboarding flow research", "dev", "NEW", "MEDIUM", 20, 12],
    ["t12", "mobile", "Clickable prototype v1", "design", "NEW", "HIGH", 30, 24],
    // Annual Brand Audit
    ["t13", "audit", "Brand asset inventory", "design", "DONE", "LOW", -25, 10],
    ["t14", "audit", "Stakeholder interviews", "design", "BLOCKED", "MEDIUM", -5, 12, "On hold until Sundaram confirms interview slots."],
  ];
  const tasks = {};
  const order = {};
  for (const [key, project, title, assignee, status, priority, deadline, estimate, description] of defs) {
    order[project] = (order[project] ?? 0) + 1;
    tasks[key] = await prisma.task.create({
      data: {
        projectId: projects[project].id, title, description: description ?? null,
        assigneeId: users[assignee].id, status, priority,
        deadline: daysFromNow(deadline), estimateHours: estimate, orderIndex: order[project],
      },
    });
  }
  return tasks;
}

async function createTimesheets(users, tasks) {
  // [user, task, days ago, hours, billable]
  const entries = [
    ["dev", "t1", 50, 4, true], ["dev", "t1", 49, 4, true],
    ["dev", "t5", 10, 6, true], ["dev", "t5", 8, 7, true], ["dev", "t5", 3, 6, true],
    ["dev", "t6", 2, 5, true], ["dev", "t7", 1, 1.5, false],
    ["design", "t2", 41, 6, true], ["design", "t2", 40, 5, true],
    ["design", "t3", 32, 7, true], ["design", "t3", 30, 8, true],
    ["design", "t4", 6, 6, true], ["design", "t4", 4, 5, true], ["design", "t4", 1, 3, true],
    ["design", "t13", 26, 6, true], ["design", "t13", 25, 3, false],
    ["pm", "t10", 9, 2, false], ["pm", "t1", 50, 2, true],
  ];
  const logged = {};
  for (const [userKey, taskKey, ago, hours, isBillable] of entries) {
    const rate = Number(users[userKey].hourlyRate);
    await prisma.timesheet.create({
      data: {
        taskId: tasks[taskKey].id, userId: users[userKey].id, date: daysFromNow(-ago),
        hours, isBillable, rate, amount: hours * rate,
      },
    });
    logged[taskKey] = (logged[taskKey] ?? 0) + hours;
  }
  for (const [taskKey, hours] of Object.entries(logged)) {
    await prisma.task.update({ where: { id: tasks[taskKey].id }, data: { loggedHours: hours } });
  }
}

async function createExpenses(users, projects) {
  const rows = [
    { createdById: users.dev.id, projectId: projects.web.id, description: "Test device rental (2 phones, 1 week)", amount: 6500, date: daysFromNow(-12), billable: true, approved: true },
    { createdById: users.design.id, projectId: projects.web.id, description: "Stock photo licences", amount: 4200, date: daysFromNow(-20), billable: true, approved: true },
    { createdById: users.dev.id, projectId: projects.web.id, description: "Client visit travel", amount: 3800, date: daysFromNow(-3), billable: false, approved: false },
    { createdById: users.design.id, projectId: projects.audit.id, description: "Printed brand samples", amount: 2100, date: daysFromNow(-24), billable: false, approved: true },
  ];
  for (const data of rows) await prisma.expense.create({ data });
}

/** Create a document (order, invoice or bill) with priced lines. */
function priced(lines) {
  return computeDocumentTotals(lines);
}

async function createSalesOrders(users, partners, projects, products) {
  const so1 = priced([
    { productId: products.dev.id, description: "Web development", quantity: 130, unit: "hour", unitPrice: 3000, taxPercent: 18 },
    { productId: products.design.id, description: "UX/UI design", quantity: 50, unit: "hour", unitPrice: 2500, taxPercent: 18 },
    { productId: products.pm.id, description: "Project management", quantity: 10, unit: "hour", unitPrice: 3500, taxPercent: 18 },
  ]);
  const so2 = priced([
    { productId: products.dev.id, description: "Web development", quantity: 60, unit: "hour", unitPrice: 3000, taxPercent: 18 },
    { productId: products.design.id, description: "UX/UI design", quantity: 20, unit: "hour", unitPrice: 2500, taxPercent: 18 },
  ]);
  const so3 = priced([
    { productId: products.design.id, description: "Brand audit design hours", quantity: 40, unit: "hour", unitPrice: 2500, taxPercent: 18 },
  ]);
  const base = (doc) => ({ subtotal: doc.subtotal, taxTotal: doc.taxTotal, total: doc.total, lines: { create: doc.lines } });

  const confirmed = await prisma.salesOrder.create({
    data: {
      number: "SO-2026-001", partnerId: partners.northwind.id, projectId: projects.web.id,
      date: daysFromNow(-58), validUntil: daysFromNow(-28), status: "CONFIRMED", paymentTerms: "40% / 30% / 30% by milestone",
      requestedById: users.sales.id, requestedAt: daysFromNow(-58),
      approvedById: users.admin.id, approvedAt: daysFromNow(-57), approvalNote: "Approved. Scope matches the signed proposal.",
      ...base(so1),
    },
  });
  await prisma.salesOrder.create({
    data: {
      number: "SO-2026-002", partnerId: partners.bluepeak.id, projectId: projects.mobile.id,
      date: daysFromNow(-4), validUntil: daysFromNow(26), status: "PENDING_APPROVAL", paymentTerms: "50% upfront, 50% on delivery",
      requestedById: users.sales.id, requestedAt: daysFromNow(-4), note: "Customer asked for a start date in two weeks.",
      ...base(so2),
    },
  });
  await prisma.salesOrder.create({
    data: {
      number: "SO-2026-003", partnerId: partners.sundaram.id, projectId: projects.audit.id,
      date: daysFromNow(-1), validUntil: daysFromNow(29), status: "DRAFT", requestedById: users.sales.id,
      ...base(so3),
    },
  });
  return { confirmed };
}

async function createPurchasingAndBilling(users, partners, projects, products, salesOrders) {
  const base = (doc) => ({ subtotal: doc.subtotal, taxTotal: doc.taxTotal, total: doc.total, lines: { create: doc.lines } });

  const po1Doc = priced([{ productId: products.photo.id, description: "Product photography", quantity: 2, unit: "day", unitPrice: 18000, taxPercent: 18 }]);
  const po2Doc = priced([{ productId: products.hosting.id, description: "Cloud hosting", quantity: 6, unit: "month", unitPrice: 4200, taxPercent: 18 }]);
  const po3Doc = priced([{ productId: products.print.id, description: "Print collateral", quantity: 1, unit: "batch", unitPrice: 28000, taxPercent: 12 }]);

  const po1 = await prisma.purchaseOrder.create({
    data: {
      number: "PO-2026-001", partnerId: partners.pixelforge.id, projectId: projects.web.id, linkedSalesOrderId: salesOrders.confirmed.id,
      date: daysFromNow(-45), expectedDate: daysFromNow(-30), status: "CONFIRMED",
      requestedById: users.pm.id, requestedAt: daysFromNow(-45), approvedById: users.admin.id, approvedAt: daysFromNow(-44),
      ...base(po1Doc),
    },
  });
  const po2 = await prisma.purchaseOrder.create({
    data: {
      number: "PO-2026-002", partnerId: partners.cloudnine.id, projectId: projects.web.id,
      date: daysFromNow(-20), expectedDate: daysFromNow(-15), status: "CONFIRMED",
      requestedById: users.pm.id, requestedAt: daysFromNow(-20), approvedById: users.admin.id, approvedAt: daysFromNow(-19),
      ...base(po2Doc),
    },
  });
  const po3 = await prisma.purchaseOrder.create({
    data: {
      number: "PO-2026-003", partnerId: partners.shreeprint.id, projectId: projects.audit.id,
      date: daysFromNow(-2), expectedDate: daysFromNow(12), status: "PENDING_APPROVAL",
      requestedById: users.pm.id, requestedAt: daysFromNow(-2), note: "Brochure reprint for the audit read-out.",
      ...base(po3Doc),
    },
  });
  await prisma.purchaseOrderActivity.createMany({
    data: [
      { purchaseOrderId: po1.id, userId: users.pm.id, action: "CREATED", tags: [], createdAt: daysFromNow(-45) },
      { purchaseOrderId: po1.id, userId: users.admin.id, action: "APPROVED", comment: "Confirmed with PixelForge.", tags: ["REVIEWED"], createdAt: daysFromNow(-44) },
      { purchaseOrderId: po2.id, userId: users.pm.id, action: "CREATED", tags: [], createdAt: daysFromNow(-20) },
      { purchaseOrderId: po2.id, userId: users.admin.id, action: "APPROVED", tags: [], createdAt: daysFromNow(-19) },
      { purchaseOrderId: po3.id, userId: users.pm.id, action: "CREATED", tags: ["FOLLOW_UP"], createdAt: daysFromNow(-2) },
    ],
  });

  // Vendor bills
  const bill1 = await prisma.vendorBill.create({
    data: {
      number: "BILL-2026-001", partnerId: partners.pixelforge.id, projectId: projects.web.id, purchaseOrderId: po1.id,
      date: daysFromNow(-28), dueDate: daysFromNow(-13), status: "PAID", ...base(po1Doc),
    },
  });
  await prisma.vendorBill.create({
    data: {
      number: "BILL-2026-002", partnerId: partners.cloudnine.id, projectId: projects.web.id, purchaseOrderId: po2.id,
      date: daysFromNow(-6), dueDate: daysFromNow(9), status: "CONFIRMED", ...base(po2Doc),
    },
  });
  const bill3Doc = priced([{ description: "Analytics & tracking setup", quantity: 1, unit: "job", unitPrice: 15000, taxPercent: 18 }]);
  const bill3 = await prisma.vendorBill.create({
    data: {
      number: "BILL-2026-003", partnerId: partners.orbit.id, projectId: projects.web.id,
      date: daysFromNow(-21), dueDate: daysFromNow(-6), status: "PARTIAL", ...base(bill3Doc),
    },
  });

  // Customer invoices
  const inv1Doc = priced([{ productId: null, description: "Milestone 1 (40%): design and development", quantity: 1, unit: "milestone", unitPrice: 220000, taxPercent: 18 }]);
  const inv2Doc = priced([{ productId: null, description: "Milestone 2 (30%): checkout and integrations", quantity: 1, unit: "milestone", unitPrice: 165000, taxPercent: 18 }]);
  const inv3Doc = priced([{ productId: products.design.id, description: "Brand audit discovery", quantity: 10, unit: "hour", unitPrice: 2500, taxPercent: 18 }]);

  const inv1 = await prisma.customerInvoice.create({
    data: {
      number: "INV-2026-001", partnerId: partners.northwind.id, projectId: projects.web.id, salesOrderId: salesOrders.confirmed.id,
      date: daysFromNow(-30), dueDate: daysFromNow(-15), status: "PAID", ...base(inv1Doc),
    },
  });
  await prisma.customerInvoice.create({
    data: {
      number: "INV-2026-002", partnerId: partners.northwind.id, projectId: projects.web.id, salesOrderId: salesOrders.confirmed.id,
      date: daysFromNow(-12), dueDate: daysFromNow(-2), status: "SENT", ...base(inv2Doc),
    },
  });
  await prisma.customerInvoice.create({
    data: {
      number: "INV-2026-003", partnerId: partners.sundaram.id, projectId: projects.audit.id,
      date: daysFromNow(-1), dueDate: daysFromNow(14), status: "DRAFT", ...base(inv3Doc),
    },
  });

  // Payments
  await prisma.payment.createMany({
    data: [
      { invoiceId: inv1.id, partnerId: partners.northwind.id, amount: inv1Doc.total, date: daysFromNow(-20), method: "Bank transfer", reference: "NEFT N2026112001" },
      { vendorBillId: bill1.id, partnerId: partners.pixelforge.id, amount: po1Doc.total, date: daysFromNow(-10), method: "Bank transfer", reference: "NEFT V2026112602" },
      { vendorBillId: bill3.id, partnerId: partners.orbit.id, amount: 10000, date: daysFromNow(-8), method: "UPI", reference: "UPI 4410029983" },
    ],
  });
}

async function createComments(users, tasks) {
  await prisma.taskComment.createMany({
    data: [
      { taskId: tasks.t5.id, authorId: users.dev.id, content: "Coupon + cash-on-delivery combination fails validation. Fixing today." },
      { taskId: tasks.t7.id, authorId: users.pm.id, content: "Followed up with Northwind's IT team again this morning." },
      { taskId: tasks.t4.id, authorId: users.design.id, content: "Uploaded the mobile breakpoints for review." },
    ],
  });
}

/** Store each project's revenue, cost and progress using the shared maths. */
async function syncProjects() {
  const projects = await prisma.project.findMany({
    include: {
      salesOrders: true,
      purchaseOrders: true,
      vendorBills: true,
      expenses: true,
      tasks: { include: { timesheets: { include: { user: { select: { hourlyRate: true } } } } } },
    },
  });
  for (const p of projects) {
    const money = computeProjectFinancials({
      salesOrders: p.salesOrders,
      purchaseOrders: p.purchaseOrders,
      vendorBills: p.vendorBills,
      expenses: p.expenses,
      timesheets: p.tasks.flatMap((t) => t.timesheets),
    });
    await prisma.project.update({
      where: { id: p.id },
      data: { totalRevenue: money.revenue, totalCost: money.cost, progressPct: computeProgress(p.tasks) },
    });
    console.log(`  ${p.code}  revenue ₹${money.revenue}  cost ₹${money.cost}  profit ₹${money.profit}  progress ${computeProgress(p.tasks)}%`);
  }
}

async function main() {
  await guard();
  console.log("Seeding OneFlow demo data…");
  await wipe();
  const users = await createUsers();
  const partners = await createPartners();
  const products = await createProducts();
  const projects = await createProjects(users, partners);
  const tasks = await createTasks(users, projects);
  await createTimesheets(users, tasks);
  await createExpenses(users, projects);
  const salesOrders = await createSalesOrders(users, partners, projects, products);
  await createPurchasingAndBilling(users, partners, projects, products, salesOrders);
  await createComments(users, tasks);
  await syncProjects();
  console.log(`Done. Sign in with any @oneflow.test account and the password ${DEMO_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error(err.message ?? err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
