import Link from "next/link";
import Logo from "@/components/Logo";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/#features" },
      { label: "Workflow", href: "/#workflow" },
      { label: "Roles", href: "/#roles" },
      { label: "Assistant", href: "/dashboard/assistant" },
    ],
  },
  {
    title: "App",
    links: [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Projects", href: "/dashboard/projects" },
      { label: "Analytics", href: "/dashboard/analytics" },
      { label: "Sign in", href: "/login" },
    ],
  },
];

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="relative z-10 border-t border-border">
      <div className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.6fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-sm text-[14px] leading-relaxed text-muted-foreground">
              Plan to bill in one place. Projects, tasks, hours and money, with profit per project in real time.
            </p>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="of-eyebrow mb-4">{col.title}</p>
              <ul className="space-y-2.5">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <Link href={l.href} className="text-[14px] text-muted-foreground transition-colors hover:text-foreground">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-border pt-6 sm:flex-row sm:items-center">
          <p className="font-mono text-[11px] text-muted-foreground">© {year} OneFlow</p>
          <p className="font-mono text-[11px] text-muted-foreground">Plan → Execute → Bill</p>
        </div>
      </div>
    </footer>
  );
}
