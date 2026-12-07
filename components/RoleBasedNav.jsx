"use client";

import { useSession } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  ChevronDown,
  CreditCard,
  Database,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  Package,
  Receipt,
  ScrollText,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Timer,
  Users,
  Wallet,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const I = {
  dashboard: { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  projects: { label: "Projects", href: "/dashboard/projects", icon: FolderKanban },
  myProjects: { label: "My Projects", href: "/dashboard/projects", icon: FolderKanban },
  tasks: { label: "My Tasks", href: "/dashboard/tasks", icon: ListChecks },
  timesheets: { label: "Timesheets", href: "/dashboard/timesheets", icon: Timer },
  expenses: { label: "Expenses", href: "/dashboard/expenses", icon: Wallet },
  users: { label: "Users", href: "/dashboard/users", icon: Users },
  salesOrders: { label: "Sales Orders", href: "/dashboard/sales-orders", icon: ShoppingCart },
  purchaseOrders: { label: "Purchase Orders", href: "/dashboard/purchase-orders", icon: ShoppingBag },
  invoices: { label: "Invoices", href: "/dashboard/invoices", icon: Receipt },
  vendorBills: { label: "Vendor Bills", href: "/dashboard/vendor-bills", icon: CreditCard },
  partners: { label: "Customers & Vendors", href: "/dashboard/partners", icon: Users },
  products: { label: "Products", href: "/dashboard/products", icon: Package },
  analytics: { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  activity: { label: "Order Activity", href: "/dashboard/sales-orders/activities", icon: Activity },
  logs: { label: "Audit Log", href: "/dashboard/logs", icon: ScrollText },
  database: { label: "Database", href: "/dashboard/database", icon: Database },
  assistant: { label: "Assistant", href: "/dashboard/assistant", icon: Sparkles },
};

// Main links first; anything after `main` goes into the "More" menu.
const NAV = {
  ADMIN: {
    main: [I.dashboard, I.projects, I.users, I.salesOrders, I.invoices, I.vendorBills],
    more: [I.purchaseOrders, I.expenses, I.partners, I.products, I.analytics, I.logs, I.database, I.assistant],
  },
  PROJECT_MANAGER: {
    main: [I.dashboard, I.projects, I.tasks, I.purchaseOrders, I.expenses, I.analytics],
    more: [I.invoices, I.assistant],
  },
  TEAM_MEMBER: {
    main: [I.dashboard, I.myProjects, I.tasks, I.timesheets, I.expenses],
    more: [I.assistant],
  },
  SALES: {
    main: [I.dashboard, I.salesOrders, I.invoices, I.partners, I.analytics],
    more: [I.activity, I.products, I.assistant],
  },
  FINANCE: {
    main: [I.dashboard, I.invoices, I.vendorBills, I.purchaseOrders, I.expenses, I.projects],
    more: [I.partners, I.products, I.analytics, I.assistant],
  },
};

const ROLE_LABELS = {
  ADMIN: "Admin",
  PROJECT_MANAGER: "Project Manager",
  TEAM_MEMBER: "Team Member",
  SALES: "Sales",
  FINANCE: "Finance",
};

function isActive(pathname, href) {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(href + "/");
}

export default function RoleBasedNav() {
  const { data: session } = useSession();
  const pathname = usePathname();

  if (!session?.user) return null;

  const userRole = session.user.role || "TEAM_MEMBER";
  const { main, more } = NAV[userRole] || NAV.TEAM_MEMBER;
  // The most specific match wins, so /dashboard/sales-orders/activities doesn't also light up Sales Orders.
  const active = [...main, ...more]
    .filter((item) => isActive(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const moreActive = more.some((item) => item.href === active);

  return (
    <div className="flex items-center gap-3">
      {/* Scrolls sideways on narrow screens instead of wrapping */}
      <nav
        aria-label="Dashboard"
        className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {main.map((item) => {
          const Icon = item.icon;
          const current = item.href === active;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "relative inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] font-medium transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]",
                current ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              )}
            >
              <Icon className={cn("h-4 w-4", current && "text-brand")} />
              <span className="hidden lg:inline">{item.label}</span>
              <span className="sr-only lg:hidden">{item.label}</span>
            </Link>
          );
        })}

        {more.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-3 text-[13px] font-medium transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]",
                moreActive ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              )}
            >
              More <ChevronDown className="h-3.5 w-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              {more.map((item) => {
                const Icon = item.icon;
                return (
                  <DropdownMenuItem key={item.href} asChild>
                    <Link href={item.href} aria-current={item.href === active ? "page" : undefined} className="flex items-center gap-2">
                      <Icon className={cn("h-4 w-4", item.href === active && "text-brand")} />
                      {item.label}
                    </Link>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </nav>

      {/* User role tag */}
      <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground xl:inline-flex">
        <span className="h-1.5 w-1.5 rounded-full bg-brand" />
        {ROLE_LABELS[userRole]}
      </span>
    </div>
  );
}
