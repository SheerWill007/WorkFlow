"use client";

import { useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SmoothScroll from "@/components/landing/SmoothScroll";
import TruckStory from "@/components/landing/story/TruckStory";
import Footer from "@/components/Footer";
import {
  ArrowRight, Target, ClipboardList, Clock, Receipt, Users, BarChart3,
  ShieldCheck, Briefcase, UserCog, LineChart, Wallet,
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

const ROLES = [
  { key: "pm", icon: Briefcase, title: "Project Manager", points: ["Create and edit projects", "Assign people and tasks", "Raise purchase orders", "Approve expenses"] },
  { key: "team", icon: Users, title: "Team Member", points: ["See assigned tasks", "Update task status", "Log hours", "Submit expenses"] },
  { key: "sales", icon: LineChart, title: "Sales", points: ["Create sales orders", "Track approvals", "Issue customer invoices", "Follow activity logs"] },
  { key: "finance", icon: Receipt, title: "Finance", points: ["Manage purchase orders", "Record vendor bills", "Approve expenses", "Read profitability"] },
  { key: "admin", icon: UserCog, title: "Admin", points: ["Approve new users", "Manage roles", "Browse the database", "Read audit logs"] },
];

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

/* ---------- Page ---------- */

export default function Home() {
  const [role, setRole] = useState(ROLES[0].key);
  const activeRole = ROLES.find((r) => r.key === role);

  return (
    <>
      <SiteHeader />
      <SmoothScroll />

      <main className="relative">
        <TruckStory />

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

        {/* 03 Roles */}
        <section id="roles" className="mx-auto max-w-[1320px] scroll-mt-24 px-4 pb-24 sm:px-6 sm:pb-32">
          <SectionHead index="02" eyebrow="Roles" title="One app." accent="Five points of view.">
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
