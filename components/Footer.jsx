import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import Sheet from "@/components/Sheet";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/#features" },
      { label: "Journey", href: "/#journey" },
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
    <footer>
      <div className="grid border-b border-border md:grid-cols-[2fr_1fr_1fr] md:divide-x md:divide-border">
        <div className="px-5 py-8 sm:px-7">
          <LogoMark className="h-14 w-14" />
          <p className="of-display mt-10 max-w-[14ch] text-3xl sm:text-4xl">Plan to bill in one place</p>
          <p className="mt-4 max-w-sm text-[15px] leading-[1.45]">
            Projects, tasks, hours and money, with profit per project in real time.
          </p>
        </div>

        {COLUMNS.map((col) => (
          <div key={col.title} className="border-t border-border px-5 py-8 sm:px-7 md:border-t-0">
            <p className="of-label mb-6">{col.title}</p>
            <ul className="space-y-2.5">
              {col.links.map((l) => (
                <li key={l.label}>
                  <Link href={l.href} className="of-link text-[15px]">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <Sheet className="border-b border-border">
        <svg viewBox="0 0 1000 190" className="block w-full px-8 py-9 sm:px-10" aria-hidden="true">
          <text
            x="500"
            y="172"
            textAnchor="middle"
            textLength="985"
            lengthAdjust="spacingAndGlyphs"
            className="font-display text-[226px] font-bold uppercase"
            fill="var(--background)"
            stroke="var(--foreground)"
            strokeWidth="2.4"
            paintOrder="stroke"
          >
            ONEFLOW
          </text>
        </svg>
      </Sheet>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 sm:px-7">
        <p className="of-label">© {year} OneFlow</p>
        <p className="of-label hidden sm:block">Plan → Execute → Bill</p>
        <a href="#top" className="of-label of-link text-foreground">
          Back to top ↑
        </a>
      </div>
    </footer>
  );
}
