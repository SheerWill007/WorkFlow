"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import ComprehensiveAdminDashboard from "@/components/dashboards/ComprehensiveAdminDashboard";
import ProjectManagerDashboard from "@/components/dashboards/ProjectManagerDashboard";
import TeamMemberDashboard from "@/components/dashboards/TeamMemberDashboard";
import SalesDashboard from "@/components/dashboards/SalesDashboard";
import FinanceDashboard from "@/components/dashboards/FinanceDashboard";

export default function Dashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
    } else if (status === "authenticated" && session?.user) {
      // Skip approval check for ADMIN users
      if (session.user.role === "ADMIN") {
        return; // Admins always have access
      }
      // Check approval for non-admin users
      if (!session.user.isApproved) {
        router.push("/auth/pending-approval");
      }
    }
  }, [status, session, router]);

  if (status === "loading") {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!session?.user) {
    return null;
  }

  const userRole = session.user.role || "TEAM_MEMBER";

  // Render role-based dashboard
  const renderDashboard = () => {
    switch (userRole) {
      case "ADMIN":
        return <ComprehensiveAdminDashboard user={session.user} />;
      case "PROJECT_MANAGER":
        return <ProjectManagerDashboard user={session.user} />;
      case "TEAM_MEMBER":
        return <TeamMemberDashboard user={session.user} />;
      case "SALES":
        return <SalesDashboard user={session.user} />;
      case "FINANCE":
        return <FinanceDashboard user={session.user} />;
      default:
        return <TeamMemberDashboard user={session.user} />;
    }
  };

  return (
    <div className="container mx-auto p-6 max-w-7xl">
      {renderDashboard()}
    </div>
  );
}
