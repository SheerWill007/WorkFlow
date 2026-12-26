import Logo from "@/components/Logo";
import RoleBasedNav from "@/components/RoleBasedNav";
import ThemeToggle from "@/components/ThemeToggle";
import UserNav from "@/components/UserNav";

export default function DashboardLayout({ children }) {
  return (
    <div className="of-page min-h-screen print:m-0 print:border-0">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md print:hidden">
        <div className="flex h-14 items-stretch">
          <div className="flex shrink-0 items-center border-r border-border px-4 sm:px-5">
            <Logo href="/dashboard" compact />
          </div>

          <div className="min-w-0 flex-1">
            <RoleBasedNav />
          </div>

          <ThemeToggle className="h-full w-14 shrink-0 border-l" />
          <UserNav />
        </div>
      </header>

      <main className="pt-8">
        {children}
      </main>
    </div>
  );
}
