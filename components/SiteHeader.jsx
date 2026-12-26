"use client";

import { useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { ArrowRight, Menu, X } from "lucide-react";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";

const LINKS = [
  { label: "Features", href: "/#features" },
  { label: "Journey", href: "/#journey" },
  { label: "Roles", href: "/#roles" },
];

/** Public header used on the landing, login, assistant and 404 pages: a row of drawing cells. */
export default function SiteHeader() {
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);
  const cta = session?.user
    ? { label: "Dashboard", href: "/dashboard" }
    : { label: "Sign in", href: "/login" };

  return (
    <header className="fixed inset-x-1.5 top-1.5 z-40 md:inset-x-2 md:top-2">
      <div className="flex h-14 items-stretch border border-border bg-background/90 backdrop-blur-md">
        <div className="flex items-center px-4 md:px-5">
          <Logo />
        </div>

        <nav aria-label="Main" className="ml-auto hidden items-stretch md:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="group relative flex w-32 items-start border-l border-border px-3 pt-2.5 transition-colors duration-300 hover:bg-foreground hover:text-background focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--brand)] lg:w-40"
            >
              <span className="of-label text-current">{l.label}</span>
              <span className="of-corner" />
            </Link>
          ))}
        </nav>

        <ThemeToggle className="ml-auto h-full w-14 border-y-0 border-l border-r-0 md:ml-0" />

        <Link
          href={cta.href}
          className="group relative hidden w-36 flex-col justify-between overflow-hidden border-l border-border px-3 py-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--brand)] sm:flex lg:w-44"
        >
          <span className="absolute inset-0 origin-bottom scale-y-0 bg-brand transition-transform duration-500 ease-sheet group-hover:scale-y-100 motion-reduce:transition-none" />
          <span className="of-label relative text-brand-ink transition-colors group-hover:text-brand-foreground">{cta.label}</span>
          <ArrowRight className="relative h-3.5 w-3.5 self-end text-brand-ink transition-colors group-hover:text-brand-foreground" />
        </Link>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="site-mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          className="inline-flex w-14 items-center justify-center border-l border-border focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--brand)] md:hidden"
        >
          {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {open && (
        <nav
          id="site-mobile-nav"
          aria-label="Mobile"
          className="of-fade-up divide-y divide-border border border-t-0 border-border bg-background md:hidden"
        >
          {[...LINKS, cta].map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="of-display flex items-center justify-between px-4 py-4 text-2xl active:bg-foreground active:text-background"
            >
              {l.label}
              <ArrowRight className="h-4 w-4 text-brand-ink" />
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
