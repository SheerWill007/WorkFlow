"use client";

import { useRef, useState } from "react";

const ROLES = [
  {
    key: "pm",
    title: "Project Manager",
    points: ["Create and edit projects", "Assign people and tasks", "Raise purchase orders", "Approve expenses"],
    screen: { name: "Task board", type: "board", columns: [["New", 3], ["In progress", 2], ["Done", 4]] },
  },
  {
    key: "team",
    title: "Team Member",
    points: ["See assigned tasks", "Update task status", "Log hours", "Submit expenses"],
    screen: {
      name: "Timesheet",
      type: "rows",
      rows: [["Site survey", "3.5 h"], ["Wireframes", "6 h", true], ["Client call", "1 h"], ["Revisions", "2.5 h"]],
    },
  },
  {
    key: "sales",
    title: "Sales",
    points: ["Create sales orders", "Track approvals", "Issue customer invoices", "Follow activity logs"],
    screen: { name: "Sales orders", type: "bars", bars: [["Draft", 40], ["Awaiting approval", 65, true], ["Approved", 85], ["Done", 55]] },
  },
  {
    key: "finance",
    title: "Finance",
    points: ["Manage purchase orders", "Record vendor bills", "Approve expenses", "Read profitability"],
    screen: { name: "Profit by project", type: "bars", bars: [["Revenue", 95], ["Vendor bills", 38], ["Hours", 22], ["Profit", 35, true]] },
  },
  {
    key: "admin",
    title: "Admin",
    points: ["Approve new users", "Manage roles", "Browse the database", "Read audit logs"],
    screen: {
      name: "User approvals",
      type: "rows",
      rows: [["New team member", "Approve", true], ["New sales user", "Approve", true], ["Finance user", "Active"], ["Project manager", "Active"]],
    },
  },
];

/** Role picker: a list of roles, a sketch of the screen each one lives in, and what they can do. */
export default function Roles() {
  const [active, setActive] = useState(0);
  const tabs = useRef([]);
  const role = ROLES[active];

  const onKeyDown = (e) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (active + step + ROLES.length) % ROLES.length;
    setActive(next);
    tabs.current[next]?.focus();
  };

  return (
    <div className="grid lg:grid-cols-[1fr_1.35fr_1fr] lg:divide-x lg:divide-border">
      <div role="tablist" aria-label="Roles" onKeyDown={onKeyDown} className="grid divide-y divide-border">
        {ROLES.map((r, i) => (
          <button
            key={r.key}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            id={`role-tab-${r.key}`}
            role="tab"
            type="button"
            aria-selected={i === active}
            aria-controls="role-panel"
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            className="group relative flex items-center justify-between gap-4 px-5 py-4 text-left transition-colors duration-300 hover:bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--brand)] aria-selected:bg-foreground aria-selected:text-background sm:px-7 sm:py-5"
          >
            <span className="of-display text-xl sm:text-2xl">{r.title}</span>
            <span className="of-label group-aria-selected:text-background">[{String(i + 1).padStart(2, "0")}]</span>
          </button>
        ))}
      </div>

      <div
        id="role-panel"
        role="tabpanel"
        aria-labelledby={`role-tab-${role.key}`}
        className="contents"
      >
        <div className="flex min-h-[320px] items-center justify-center border-t border-border p-6 sm:p-10 lg:border-t-0">
          <Screen key={role.key} {...role.screen} />
        </div>
        <ul key={role.key} className="of-fade-up flex flex-col justify-center gap-3.5 border-t border-border px-5 py-8 sm:px-7 lg:border-t-0">
          {role.points.map((p) => (
            <li key={p} className="flex items-center gap-3 text-base sm:text-lg">
              <span className="of-square" />
              {p}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** A small sketch of an app window. Illustration only, not live data. */
function Screen({ name, type, ...data }) {
  return (
    <div aria-hidden="true" className="of-fade-up w-full max-w-[440px] border-2 border-foreground bg-card">
      <p className="of-label flex items-center justify-between bg-foreground px-3 py-2 text-background">
        {name}
        <span className="flex items-center gap-1.5">
          <span className="of-square" /> Sketch
        </span>
      </p>
      {type === "board" && (
        <div className="grid grid-cols-3 divide-x divide-border">
          {data.columns.map(([title, count], c) => (
            <div key={title} className="min-h-[210px] p-2.5">
              <p className="of-label mb-2.5 truncate">{title}</p>
              <div className="space-y-2">
                {Array.from({ length: count }, (_, i) => (
                  <div key={i} className={`border border-foreground p-2 ${c === 1 && i === 0 ? "bg-brand" : "bg-background"}`}>
                    <div className="h-1 w-4/5 bg-foreground" />
                    <div className="mt-1.5 h-1 w-1/2 bg-foreground/40" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {type === "rows" && (
        <div className="divide-y divide-border">
          {data.rows.map(([title, value, on]) => (
            <div key={title} className="flex items-center justify-between px-3 py-3.5 text-[15px]">
              {title}
              <span className={`of-label px-2 py-1 ${on ? "bg-brand text-brand-foreground" : "border border-border text-foreground"}`}>{value}</span>
            </div>
          ))}
        </div>
      )}
      {type === "bars" && (
        <div className="space-y-4 p-4">
          {data.bars.map(([title, size, on]) => (
            <div key={title}>
              <p className="of-label mb-1.5 text-foreground">{title}</p>
              <div className="h-5 border border-foreground bg-background">
                <div className={`h-full ${on ? "bg-brand" : "bg-foreground"}`} style={{ width: `${size}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
