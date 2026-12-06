import Link from "next/link";

/** OneFlow mark: three nodes joined by one flowing line (plan → execute → bill). */
export function LogoMark({ className = "h-7 w-7" }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="of-logo-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--grad-a)" />
          <stop offset="0.5" stopColor="var(--grad-b)" />
          <stop offset="1" stopColor="var(--grad-c)" />
        </linearGradient>
      </defs>
      <path
        d="M7 23 C 11 23, 11 9, 16 9 S 21 23, 25 23"
        fill="none"
        stroke="url(#of-logo-grad)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="7" cy="23" r="3.4" fill="var(--foreground)" />
      <circle cx="16" cy="9" r="3.4" fill="var(--brand)" />
      <circle cx="25" cy="23" r="3.4" fill="var(--foreground)" />
    </svg>
  );
}

export default function Logo({ href = "/", className = "" }) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand)] ${className}`}
      aria-label="OneFlow home"
    >
      <LogoMark />
      <span className="font-display text-[17px] font-semibold tracking-tight text-foreground">
        OneFlow
      </span>
    </Link>
  );
}
