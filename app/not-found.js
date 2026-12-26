import Link from "next/link";
import { ArrowRight } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import Sheet from "@/components/Sheet";

const LINKS = [
  { label: "Home", href: "/" },
  { label: "Dashboard", href: "/dashboard" },
  { label: "Assistant", href: "/dashboard/assistant" },
];

export default function NotFound() {
  return (
    <div className="of-page">
      <SiteHeader />
      <main className="flex min-h-[calc(100svh-1px)] flex-col pt-16">
        <Sheet className="flex flex-1 items-center justify-center px-8 py-14">
          <p className="of-label absolute left-7 top-7">Sheet 404 / Not on file</p>
          <svg viewBox="0 0 640 270" className="w-full max-w-4xl" aria-hidden="true">
            <text
              x="320"
              y="240"
              textAnchor="middle"
              className="text-[310px] font-bold"
              letterSpacing="-12"
              fill="var(--background)"
              stroke="var(--foreground)"
              strokeWidth="2.4"
              paintOrder="stroke"
            >
              4<tspan fill="var(--brand)">0</tspan>4
            </text>
          </svg>
        </Sheet>
        <div className="grid border-t border-border lg:grid-cols-[1.62fr_1fr_1fr] lg:divide-x lg:divide-border">
          <div className="px-5 py-7 sm:px-7">
            <h1 className="of-display text-[clamp(2.25rem,5vw,4.5rem)]">
              Page <span className="text-ghost">not found.</span>
            </h1>
          </div>
          <p className="max-w-[40ch] px-5 pb-7 text-[15px] leading-[1.45] sm:px-7 lg:py-7">
            The page you&apos;re looking for doesn&apos;t exist or has moved. Pick up from one of these instead.
          </p>
          <ul className="divide-y divide-border border-t border-border lg:border-t-0">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="of-label flex items-center justify-between px-5 py-3.5 text-foreground transition-colors duration-200 hover:bg-foreground hover:text-background focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--brand)]"
                >
                  {l.label} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}
