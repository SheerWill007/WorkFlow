import SiteHeader from "@/components/SiteHeader";
import { LogoMark } from "@/components/Logo";

/** Centered card used by the password reset pages. */
export default function AuthCard({ title, subtitle, children }) {
  return (
    <>
      <SiteHeader />
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 pb-16 pt-28">
        <div aria-hidden="true" className="of-glow pointer-events-none absolute inset-x-0 bottom-0 h-[60%]" />
        <div className="relative w-full max-w-md rounded-2xl border border-border bg-card/90 p-8 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.6)] backdrop-blur-xl">
          <div className="mb-6 text-center">
            <LogoMark className="mx-auto mb-3 h-10 w-10" />
            <h1 className="font-display text-2xl font-medium tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {children}
        </div>
      </main>
    </>
  );
}
