import SiteHeader from "@/components/SiteHeader";
import Sheet from "@/components/Sheet";

/** Centered form on a drawing sheet, used by the password reset pages. */
export default function AuthCard({ title, subtitle, children }) {
  return (
    <div className="of-page">
      <SiteHeader />
      <main className="pt-16">
        <Sheet className="flex min-h-[calc(100svh-4rem)] items-center justify-center px-8 py-16">
          <div className="relative w-full max-w-md border border-foreground bg-card">
            <p className="of-label bg-foreground px-5 py-2.5 text-background">Account</p>
            <div className="p-6 sm:p-7">
              <h1 className="of-display text-3xl">{title}</h1>
              {subtitle && <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>}
              <div className="mt-6">{children}</div>
            </div>
          </div>
        </Sheet>
      </main>
    </div>
  );
}
