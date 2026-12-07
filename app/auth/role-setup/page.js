"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import RoleSelectionModal from "@/components/RoleSelectionModal";

export default function RoleSetupPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [dismissed, setDismissed] = useState(false);

  const hasRole = Boolean(session?.user?.role);
  const needsRole = status === "authenticated" && !hasRole;

  // People who already have a role, or aren't signed in, don't belong here.
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
    } else if (status === "authenticated" && hasRole) {
      router.push(session.user.isApproved ? "/dashboard" : "/auth/pending-approval");
    }
  }, [status, hasRole, session?.user?.isApproved, router]);

  if (!needsRole) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <RoleSelectionModal
        isOpen={!dismissed}
        // The modal handles the redirect once a role is saved.
        onClose={() => setDismissed(true)}
        userEmail={session?.user?.email}
        userName={session?.user?.name}
      />
    </div>
  );
}
