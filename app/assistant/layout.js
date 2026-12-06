import SiteHeader from "@/components/SiteHeader";

export default function AssistantLayout({ children }) {
  return (
    <>
      <SiteHeader />
      <main className="pt-20">
        {children}
      </main>
    </>
  );
}
