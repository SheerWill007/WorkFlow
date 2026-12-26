import Link from "next/link";

/** OneFlow mark: three nodes joined by one flowing line (plan → execute → bill). */
export function LogoMark({ className = "h-7 w-7" }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M7 23C11 23 11 9 16 9S21 23 25 23" fill="none" stroke="var(--foreground)" strokeWidth="2.4" />
      <rect x="3.5" y="19.5" width="7" height="7" fill="var(--foreground)" />
      <rect x="12.5" y="5.5" width="7" height="7" fill="var(--brand)" />
      <rect x="21.5" y="19.5" width="7" height="7" fill="var(--foreground)" />
    </svg>
  );
}

/** Mark and name. `compact` keeps only the mark on phones. */
export default function Logo({ href = "/", className = "", compact = false }) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand)] ${className}`}
      aria-label="OneFlow home"
    >
      <LogoMark className="h-8 w-8" />
      <span className={`${compact ? "hidden sm:flex" : "flex"} flex-col gap-[5px]`}>
        <span className="of-display text-[18px] leading-none">OneFlow</span>
        <span className="flex items-center gap-1.5 whitespace-nowrap font-mono text-[8.5px] uppercase leading-none tracking-[0.13em]">
          <span className="h-[5px] w-[5px] bg-brand" />
          Plan to bill
        </span>
      </span>
    </Link>
  );
}
