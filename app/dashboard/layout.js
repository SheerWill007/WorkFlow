import Logo from "@/components/Logo";
import RoleBasedNav from "@/components/RoleBasedNav";
import ThemeToggle from "@/components/ThemeToggle";
import UserNav from "@/components/UserNav";

export default function DashboardLayout({ children }) {
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border bg-background/75 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-4 px-4 sm:px-6">
          <Logo href="/dashboard" className="shrink-0" />

          <div className="min-w-0 flex-1">
            <RoleBasedNav />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <UserNav />
          </div>
        </div>
      </header>

      <main className="pt-6">
        {children}
      </main>
    </>
  );
}
