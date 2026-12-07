import { redirect } from "next/navigation";

// The assistant now lives inside the dashboard.
export default function AssistantRedirect() {
  redirect("/dashboard/assistant");
}
