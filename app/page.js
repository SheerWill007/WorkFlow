"use client";

import { useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import Footer from "@/components/Footer";
import {
  ArrowRight, Target, ClipboardList, Clock, Receipt, Users, BarChart3,
  Check, ShieldCheck, Briefcase, UserCog, LineChart, Wallet,
} from "lucide-react";

/* ---------- Content ---------- */

const FEATURES = [
  { icon: Target, title: "Projects", q: "What are we building?", desc: "Budgets, deadlines, managers and members, with progress you can see at a glance." },
  { icon: ClipboardList, title: "Tasks", q: "What happens next?", desc: "A drag-and-drop board from New to In Progress, Blocked and Done, with comments and covers." },
  { icon: Clock, title: "Timesheets", q: "Where did the hours go?", desc: "Log time per task, mark it billable or not, and cost it at each person's hourly rate." },
  { icon: Receipt, title: "Billing", q: "What do we invoice?", desc: "Sales orders, purchase orders, customer invoices and vendor bills, linked to the project." },
  { icon: Wallet, title: "Expenses", q: "Who paid for what?", desc: "Team out-of-pocket costs with receipts, approval and a billable flag." },
  { icon: BarChart3, title: "Analytics", q: "Are we making money?", desc: "Revenue, cost and profit per project, plus utilisation and completion trends." },
];

const STEPS = [
  { key: "plan", title: "Plan", desc: "Create the project, set the budget, and assign a manager and team.", detail: "Project · Members · Budget" },
  { key: "sell", title: "Sell", desc: "Raise a sales order for what the customer buys and route it for approval.", detail: "Sales order · Approval" },
  { key: "execute", title: "Execute", desc: "Work the board, log hours and file expenses against the right tasks.", detail: "Tasks · Timesheets · Expenses" },
  { key: "bill", title: "Bill", desc: "Invoice the customer, record vendor bills, and see profit update.", detail: "Invoice · Vendor bill · Payment" },
];

const ROLES = [
  { key: "pm", icon: Briefcase, title: "Project Manager", points: ["Create and edit projects", "Assign people and tasks", "Raise purchase orders", "Approve expenses"] },
  { key: "team", icon: Users, title: "Team Member", points: ["See assigned tasks", "Update task status", "Log hours", "Submit expenses"] },
  { key: "sales", icon: LineChart, title: "Sales", points: ["Create sales orders", "Track approvals", "Issue customer invoices", "Follow activity logs"] },
  { key: "finance", icon: Receipt, title: "Finance", points: ["Manage purchase orders", "Record vendor bills", "Approve expenses", "Read profitability"] },
  { key: "admin", icon: UserCog, title: "Admin", points: ["Approve new users", "Manage roles", "Browse the database", "Read audit logs"] },
];

/* Illustrative numbers for the product preview only */
const PREVIEW = {
  projects: [
    { name: "Website relaunch", status: "In progress", progress: 68, budget: "₹4.8L" },
    { name: "Mobile onboarding", status: "Planned", progress: 12, budget: "₹2.1L" },
    { name: "Annual audit", status: "On hold", progress: 40, budget: "₹1.5L" },
  ],
  board: [
    { col: "New", items: ["Wireframes v2", "Copy review"] },
    { col: "In progress", items: ["Checkout flow", "API auth"] },
    { col: "Blocked", items: ["Payment keys"] },
    { col: "Done", items: ["Kickoff", "Moodboard", "Sitemap"] },
  ],
  money: [
    { label: "Revenue", value: "₹6.20L", bar: 100 },
    { label: "Cost", value: "₹3.85L", bar: 62 },
    { label: "Profit", value: "₹2.35L", bar: 38 },
  ],
};

/* ---------- Small building blocks ---------- */

function SectionHead({ index, eyebrow, title, accent, children }) {
  return (
    <header className="mb-10 max-w-2xl sm:mb-14">
      <p className="of-eyebrow mb-4">
        <span className="text-brand">{index}</span>
        <span className="mx-2 opacity-50">/</span>
        {eyebrow}
      </p>
      <h2 className="text-3xl font-medium tracking-tight text-foreground sm:text-[44px] sm:leading-[1.05]">
        {title} {accent && <span className="of-accent">{accent}</span>}
      </h2>
      {children && <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground sm:text-base">{children}</p>}
    </header>
  );
}

function PreviewTabs() {
  const tabs = [
    { key: "projects", label: "Projects" },
    { key: "board", label: "Task board" },
    { key: "money", label: "Profit" },
  ];
  const [tab, setTab] = useState("projects");

  return (
    <div className="of-panel overflow-hidden shadow-[0_30px_80px_-30px_rgba(0,0,0,0.6)]">
      {/* Window bar */}
      <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--line-hi)]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--line-hi)]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--line-hi)]" />
        </div>
        <div role="tablist" aria-label="Product preview" className="flex items-center gap-1 rounded-lg bg-accent/60 p-0.5">
          {tabs.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors sm:px-3 ${
                tab === t.key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="hidden font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground sm:inline">
          Sample data
        </span>
      </div>

      <div className="min-h-[300px] p-4 sm:p-6" role="tabpanel">
        {tab === "projects" && (
          <div className="space-y-2.5">
            {PREVIEW.projects.map((p) => (
              <div key={p.name} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-background/40 p-3.5 sm:grid-cols-[1.4fr_0.8fr_1.4fr_auto]">
                <span className="font-medium text-foreground">{p.name}</span>
                <span className="justify-self-end font-mono text-[11px] text-muted-foreground sm:justify-self-start">{p.status}</span>
                <div className="col-span-2 flex items-center gap-3 sm:col-span-1">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-accent">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${p.progress}%` }} />
                  </div>
                  <span className="w-9 text-right font-mono text-[11px] text-muted-foreground">{p.progress}%</span>
                </div>
                <span className="hidden font-mono text-[12px] text-foreground sm:inline">{p.budget}</span>
              </div>
            ))}
          </div>
        )}

        {tab === "board" && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {PREVIEW.board.map((c) => (
              <div key={c.col} className="rounded-xl border border-border bg-background/40 p-3">
                <p className="mb-3 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  {c.col}
                  <span>{c.items.length}</span>
                </p>
                <div className="space-y-2">
                  {c.items.map((i) => (
                    <div key={i} className={`rounded-lg border px-2.5 py-2 text-[13px] ${c.col === "Blocked" ? "border-brand/40 bg-brand-soft text-foreground" : "border-border bg-card text-foreground"}`}>
                      {i}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "money" && (
          <div className="grid gap-6 md:grid-cols-[1fr_1.2fr] md:items-center">
            <div>
              <p className="of-eyebrow mb-2">Website relaunch</p>
              <p className="font-display text-5xl font-medium tracking-tight text-foreground">37.9%</p>
              <p className="mt-1 text-sm text-muted-foreground">margin, from linked sales orders, bills, hours and expenses</p>
            </div>
            <div className="space-y-4">
              {PREVIEW.money.map((m) => (
                <div key={m.label}>
                  <div className="mb-1.5 flex justify-between text-[13px]">
                    <span className="text-muted-foreground">{m.label}</span>
                    <span className="font-mono text-foreground">{m.value}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-accent">
                    <div
                      className={`h-full rounded-full ${m.label === "Profit" ? "bg-brand" : "bg-foreground/70"}`}
                      style={{ width: `${m.bar}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Page ---------- */

export default function Home() {
  const [role, setRole] = useState(ROLES[0].key);
  const activeRole = ROLES.find((r) => r.key === role);

  return (
    <>
      <SiteHeader />

      <main className="relative">
        {/* Hero */}
        <section className="relative overflow-hidden pt-32 sm:pt-40">
          <div className="mx-auto max-w-[1320px] px-4 text-center sm:px-6">
            <Link
              href="#workflow"
              className="of-pill of-fade-up mx-auto mb-8 inline-flex items-center gap-2.5 py-1 pl-1 pr-3 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
            >
              <span className="of-tag">NEW</span>
              Sales orders now go through approval
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            <h1 className="of-title of-fade-up mx-auto max-w-4xl text-[44px] sm:text-7xl lg:text-[88px]" style={{ animationDelay: "60ms" }}>
              Plan it. Run it.
              <br />
              Bill it, in <span className="of-accent">one flow.</span>
            </h1>

            <p className="of-fade-up mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg" style={{ animationDelay: "120ms" }}>
              OneFlow takes a project from the first plan to the last invoice. Tasks, hours,
              expenses, sales and purchase orders live in one place, so profit per project is
              always one click away.
            </p>

            <div className="of-fade-up mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row" style={{ animationDelay: "180ms" }}>
              <Link href="/login" className="of-btn of-btn-primary w-full sm:w-auto">
                Get started <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="#features" className="of-btn of-btn-ghost w-full sm:w-auto">
                Explore features
              </Link>
            </div>

            <ul className="of-fade-up mx-auto mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] text-muted-foreground" style={{ animationDelay: "240ms" }}>
              {["Role-based access", "Admin-approved sign-ups", "Google sign-in"].map((t) => (
                <li key={t} className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-brand" /> {t}
                </li>
              ))}
            </ul>
          </div>

          {/* Horizon glow + product preview */}
          <div className="relative mx-auto mt-16 max-w-[1120px] px-4 sm:mt-20 sm:px-6">
            <div aria-hidden="true" className="of-glow pointer-events-none absolute inset-x-0 -top-40 h-80" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-[8%] -top-px h-px bg-gradient-to-r from-transparent via-[var(--brand)] to-transparent opacity-60" />
            <div className="relative">
              <PreviewTabs />
            </div>
          </div>
        </section>

        {/* Stats strip */}
        <section aria-label="OneFlow at a glance" className="mx-auto mt-20 max-w-[1320px] px-4 sm:px-6">
          <dl className="grid grid-cols-2 divide-border border-y border-border md:grid-cols-4 md:divide-x">
            {[
              ["5", "Roles, each with its own dashboard"],
              ["4", "Task states, from New to Done"],
              ["5", "Money documents linked to projects"],
              ["1", "Place for all of it"],
            ].map(([n, label]) => (
              <div key={label} className="px-4 py-7 sm:px-6">
                <dt className="sr-only">{label}</dt>
                <dd className="font-display text-4xl font-medium tracking-tight text-foreground">{n}</dd>
                <dd className="mt-1 text-[13px] text-muted-foreground">{label}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* 01 Features */}
        <section id="features" className="mx-auto max-w-[1320px] scroll-mt-24 px-4 py-24 sm:px-6 sm:py-32">
          <SectionHead index="01" eyebrow="Features" title="Six questions." accent="One answer.">
            Every part of running a project has its own screen, and every screen reads from the same records.
          </SectionHead>

          <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <article key={f.title} className="group bg-background p-6 transition-colors hover:bg-card sm:p-8">
                <div className="mb-8 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                  <f.icon className="h-5 w-5 text-muted-foreground transition-colors group-hover:text-brand" />
                </div>
                <p className="of-eyebrow mb-2">{f.title}</p>
                <h3 className="mb-2 text-xl font-medium text-foreground">{f.q}</h3>
                <p className="text-[14px] leading-relaxed text-muted-foreground">{f.desc}</p>
              </article>
            ))}
          </div>
        </section>

        {/* 02 Workflow */}
        <section id="workflow" className="mx-auto max-w-[1320px] scroll-mt-24 px-4 pb-24 sm:px-6 sm:pb-32">
          <SectionHead index="02" eyebrow="Workflow" title="From quote to cash," accent="every step linked.">
            Each document points at its project, so revenue, cost and profit add themselves up as the work happens.
          </SectionHead>

          <div className="grid gap-6 lg:grid-cols-[1fr_0.9fr]">
            <ol className="space-y-3">
              {STEPS.map((s, i) => (
                <li key={s.key} className="of-panel flex gap-4 p-5 sm:p-6">
                  <span className="font-mono text-[11px] text-brand">{String(i + 1).padStart(2, "0")}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-lg font-medium text-foreground">{s.title}</h3>
                      <span className="rounded-full border border-border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                        {s.detail}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{s.desc}</p>
                  </div>
                </li>
              ))}
            </ol>

            {/* Project ledger card */}
            <div className="of-panel flex flex-col overflow-hidden font-mono text-[12.5px]">
              <div className="flex items-center justify-between border-b border-border px-5 py-3">
                <span className="text-muted-foreground">project · website-relaunch</span>
                <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">sample</span>
              </div>
              <div className="flex-1 space-y-2.5 p-5">
                {[
                  ["SO-0142", "Sales order", "+ 6,20,000", "approved"],
                  ["PO-0088", "Purchase order", "− 1,40,000", "confirmed"],
                  ["TS", "312 h logged", "− 1,95,000", "billable"],
                  ["EXP", "Expenses", "−   50,000", "approved"],
                  ["INV-0217", "Customer invoice", "  6,20,000", "sent"],
                ].map(([id, what, amount, status]) => (
                  <div key={id} className="grid grid-cols-[72px_1fr_auto] items-center gap-3 sm:grid-cols-[84px_1fr_auto_86px]">
                    <span className="text-muted-foreground">{id}</span>
                    <span className="truncate text-foreground">{what}</span>
                    <span className="text-right text-foreground">{amount}</span>
                    <span className="hidden justify-self-end rounded-full bg-brand-soft px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] text-brand sm:inline">
                      {status}
                    </span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-3 border-t border-border">
                {[["Revenue", "6.20L"], ["Cost", "3.85L"], ["Profit", "2.35L"]].map(([k, v]) => (
                  <div key={k} className="border-r border-border px-5 py-4 last:border-r-0">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{k}</p>
                    <p className={`mt-1 text-lg ${k === "Profit" ? "text-brand" : "text-foreground"}`}>₹{v}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 03 Roles */}
        <section id="roles" className="mx-auto max-w-[1320px] scroll-mt-24 px-4 pb-24 sm:px-6 sm:pb-32">
          <SectionHead index="03" eyebrow="Roles" title="One app." accent="Five points of view.">
            Everyone signs in to the same OneFlow and sees the dashboard their job needs. New accounts wait for an admin to approve them.
          </SectionHead>

          <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
            <div role="tablist" aria-label="Roles" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
              {ROLES.map((r) => (
                <button
                  key={r.key}
                  role="tab"
                  aria-selected={role === r.key}
                  onClick={() => setRole(r.key)}
                  className={`flex shrink-0 items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors ${
                    role === r.key
                      ? "border-[var(--line-hi)] bg-card text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <r.icon className={`h-4 w-4 ${role === r.key ? "text-brand" : ""}`} />
                  {r.title}
                </button>
              ))}
            </div>

            <div role="tabpanel" className="of-panel p-6 sm:p-8">
              <div className="mb-6 flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft">
                  <activeRole.icon className="h-5 w-5 text-brand" />
                </span>
                <h3 className="text-2xl font-medium text-foreground">{activeRole.title}</h3>
              </div>
              <ul className="grid gap-3 sm:grid-cols-2">
                {activeRole.points.map((p) => (
                  <li key={p} className="flex items-center gap-3 rounded-xl border border-border bg-background/40 px-4 py-3.5 text-[14px] text-foreground">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-brand" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="relative overflow-hidden border-t border-border">
          <div aria-hidden="true" className="of-glow pointer-events-none absolute inset-0" />
          <div className="relative mx-auto max-w-3xl px-4 py-24 text-center sm:px-6 sm:py-32">
            <h2 className="of-title text-4xl sm:text-6xl">
              Start your first project <span className="of-accent">today.</span>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-muted-foreground">
              Sign up, pick your role, and an admin will let you in. Sign in with Google or email.
            </p>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/login" className="of-btn of-btn-primary w-full sm:w-auto">
                Create an account <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/dashboard" className="of-btn of-btn-ghost w-full sm:w-auto">
                Open dashboard
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
