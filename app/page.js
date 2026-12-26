import Link from "next/link";
import { ArrowRight } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import Footer from "@/components/Footer";
import Sheet from "@/components/Sheet";
import SmoothScroll from "@/components/landing/SmoothScroll";
import TruckStory from "@/components/landing/story/TruckStory";
import Roles from "@/components/landing/Roles";
import { FeatureDrawing, RecordStack } from "@/components/landing/iso";

/* ---------- Content ---------- */

const STRIP = ["Projects", "Tasks", "Timesheets", "Sales orders", "Purchase orders", "Invoices", "Vendor bills", "Expenses", "Profit"];

const STATEMENT =
  "You shouldn’t need five tools to answer one question. OneFlow keeps tasks, hours, expenses and invoices on the same project, so profit is never a surprise.";

const FEATURES = [
  { drawing: "projects", title: "Projects", q: "What are we building?", desc: "Budgets, deadlines, managers and members, with progress you can see at a glance." },
  { drawing: "tasks", title: "Tasks", q: "What happens next?", desc: "A drag-and-drop board from New to In Progress, Blocked and Done, with comments and covers." },
  { drawing: "timesheets", title: "Timesheets", q: "Where did the hours go?", desc: "Log time per task, mark it billable or not, and cost it at each person’s hourly rate." },
  { drawing: "billing", title: "Billing", q: "What do we invoice?", desc: "Sales orders, purchase orders, customer invoices and vendor bills, linked to the project." },
  { drawing: "expenses", title: "Expenses", q: "Who paid for what?", desc: "Team out-of-pocket costs with receipts, approval and a billable flag." },
  { drawing: "analytics", title: "Analytics", q: "Are we making money?", desc: "Revenue, cost and profit per project, plus utilisation and completion trends." },
];

/* ---------- Building blocks ---------- */

/** Section opener: mono label, headline (its second half in ghost ink), and a short intro on the right. */
function SectionHead({ label, title, rest, children }) {
  return (
    <header className="grid border-b border-border lg:grid-cols-[2fr_1fr] lg:divide-x lg:divide-border">
      <div className="px-5 pb-8 pt-5 sm:px-7 sm:pb-12">
        <p className="of-label mb-8 sm:mb-10">{label}</p>
        <h2 className="of-display of-reveal text-[clamp(2.25rem,5.2vw,4.75rem)]">
          {title} <span className="text-ghost">{rest}</span>
        </h2>
      </div>
      <p className="max-w-[44ch] self-end px-5 pb-8 text-[15px] leading-[1.45] sm:px-7 sm:text-base lg:pb-12">{children}</p>
    </header>
  );
}

/** Words that ink in one after another as the block scrolls up the screen. */
function InkText({ text, className }) {
  const words = text.split(" ");
  return (
    <p className={`of-scrub ${className}`}>
      {words.map((word, i) => (
        <span key={i} style={{ "--at": (i / words.length).toFixed(3) }}>
          {word}{" "}
        </span>
      ))}
    </p>
  );
}

/* ---------- Page ---------- */

export default function Home() {
  return (
    <>
      <SiteHeader />
      <SmoothScroll />

      <div className="of-page">
        <main>
          <TruckStory />

          {/* What it covers: slides with the page, never on its own */}
          <div aria-hidden="true" className="overflow-hidden border-b border-border">
            <div className="of-strip flex w-max">
              {[...STRIP, ...STRIP, ...STRIP].map((item, i) => (
                <span key={i} className="of-label flex items-center gap-7 py-4 pl-7 text-foreground">
                  {item}
                  <span className="of-square" />
                </span>
              ))}
            </div>
          </div>

          {/* One record */}
          <section className="grid border-b border-border md:grid-cols-2 md:divide-x md:divide-border">
            <div className="relative order-2 border-t border-border px-4 pb-6 pt-5 sm:px-7 md:order-1 md:border-t-0">
              <p className="of-label">Fig. 01 / One record</p>
              <RecordStack className="mx-auto mt-2 w-full max-w-[560px]" />
            </div>
            <div className="order-1 flex flex-col justify-center gap-10 px-5 py-16 sm:px-10 md:order-2 lg:px-16">
              <InkText text={STATEMENT} className="of-display text-[clamp(1.75rem,3.3vw,3rem)] [text-wrap:pretty]" />
              <Link href="#features" className="of-btn of-btn-ghost w-fit">
                See what it covers <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>

          {/* Features */}
          <section id="features" className="scroll-mt-14 border-b border-border">
            <SectionHead label="Features" title="Six questions." rest="One answer.">
              Every part of running a project has its own screen, and every screen reads from the same records.
            </SectionHead>
            <div className="-mb-px -mr-px grid sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f, i) => (
                <article
                  key={f.title}
                  className="group flex flex-col border-b border-r border-border px-5 pb-7 pt-4 transition-colors duration-500 hover:bg-card sm:px-7"
                >
                  <p className="of-label flex justify-between">
                    {f.title} <span>[{String(i + 1).padStart(2, "0")}]</span>
                  </p>
                  <FeatureDrawing
                    name={f.drawing}
                    className="mx-auto my-8 h-44 transition-transform duration-500 ease-sheet group-hover:-translate-y-1.5 motion-reduce:transition-none"
                  />
                  <h3 className="of-display text-[26px]">{f.q}</h3>
                  <p className="mt-3 max-w-[40ch] text-[15px] leading-[1.45]">{f.desc}</p>
                </article>
              ))}
            </div>
          </section>

          {/* Roles */}
          <section id="roles" className="scroll-mt-14 border-b border-border">
            <SectionHead label="Roles" title="One app." rest="Five points of view.">
              Everyone signs in to the same OneFlow and sees the dashboard their job needs. New accounts wait for an admin to
              approve them.
            </SectionHead>
            <Roles />
          </section>

          {/* CTA */}
          <section className="border-b border-border">
            <Sheet>
              <div className="flex flex-col items-center px-8 py-24 text-center sm:py-32">
                <p className="of-label mb-8">Next sheet / Yours</p>
                <h2 className="of-display of-reveal max-w-[16ch] text-[clamp(2.5rem,6.4vw,6rem)]">
                  Start your first project <span className="text-[var(--brand)]">today.</span>
                </h2>
                <p className="mt-7 max-w-[46ch] text-base leading-[1.45]">
                  Sign up, pick your role, and an admin will let you in. Sign in with Google or email.
                </p>
                <div className="mt-10 flex w-full max-w-xs flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row">
                  <Link href="/login" className="of-btn of-btn-primary">
                    Create an account <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link href="/dashboard" className="of-btn of-btn-ghost">
                    Open dashboard <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </Sheet>
          </section>
        </main>

        <Footer />
      </div>
    </>
  );
}
