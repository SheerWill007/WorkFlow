"use client";

import { useSession } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FolderKanban,
  LayoutDashboard,
  Settings,
  Users,
  DollarSign,
  FileText,
  ShoppingCart,
  Receipt,
  CreditCard,
  Wallet,
  BarChart3,
  Activity,
} from "lucide-react";
import { cn } from "@/lib/utils";

// Navigation items based on role
const NAV_ITEMS = {
  ADMIN: [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Projects", href: "/dashboard/projects", icon: FolderKanban },
    { label: "Users", href: "/dashboard/users", icon: Users },
    { label: "Database", href: "/dashboard/database", icon: Activity },
    { label: "Audit Logs", href: "/dashboard/logs", icon: FileText },
    { label: "Sales Orders", href: "/dashboard/sales-orders", icon: ShoppingCart },
    { label: "Invoices", href: "/dashboard/invoices", icon: Receipt },
    { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  ],
  PROJECT_MANAGER: [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Projects", href: "/dashboard/projects", icon: FolderKanban },
    { label: "Purchase Orders", href: "/dashboard/purchase-orders", icon: ShoppingCart },
    { label: "My Tasks", href: "/dashboard/tasks", icon: FileText },
    { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  ],
  TEAM_MEMBER: [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "My Projects", href: "/dashboard/projects", icon: FolderKanban },
    { label: "My Tasks", href: "/dashboard/tasks", icon: FileText },
    { label: "Timesheets", href: "/dashboard/timesheets", icon: Receipt },
    { label: "Expenses", href: "/dashboard/expenses", icon: Wallet },
  ],
  SALES: [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Sales Orders", href: "/dashboard/sales-orders", icon: ShoppingCart },
    { label: "Activity Logs", href: "/dashboard/sales-orders/activities", icon: Activity },
    { label: "Invoices", href: "/dashboard/invoices", icon: Receipt },
    { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  ],
  FINANCE: [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Projects", href: "/dashboard/projects", icon: FolderKanban },
    { label: "Purchase Orders", href: "/dashboard/purchase-orders", icon: ShoppingCart },
    { label: "Invoices", href: "/dashboard/invoices", icon: Receipt },
    { label: "Vendor Bills", href: "/dashboard/vendor-bills", icon: CreditCard },
    { label: "Expenses", href: "/dashboard/expenses", icon: Wallet },
    { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  ],
};

// Role labels
const ROLE_LABELS = {
  ADMIN: "Admin",
  PROJECT_MANAGER: "Project Manager",
  TEAM_MEMBER: "Team Member",
  SALES: "Sales",
  FINANCE: "Finance",
};

export default function RoleBasedNav() {
  const { data: session } = useSession();
  const pathname = usePathname();

  if (!session?.user) return null;

  const userRole = session.user.role || "TEAM_MEMBER";
  const navItems = NAV_ITEMS[userRole] || NAV_ITEMS.TEAM_MEMBER;

  return (
    <div className="flex items-center gap-3">
      {/* Scrolls sideways on narrow screens instead of wrapping */}
      <nav
        aria-label="Dashboard"
        className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          // Exact match for Dashboard, startsWith for other routes
          const isActive = item.href === "/dashboard"
            ? pathname === "/dashboard"
            : pathname === item.href || pathname.startsWith(item.href + "/");

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] font-medium transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]",
                isActive
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              )}
            >
              <Icon className={cn("h-4 w-4", isActive && "text-brand")} />
              <span className="hidden lg:inline">{item.label}</span>
              <span className="sr-only lg:hidden">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* User role tag */}
      <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground xl:inline-flex">
        <span className="h-1.5 w-1.5 rounded-full bg-brand" />
        {ROLE_LABELS[userRole]}
      </span>
    </div>
  );
}
