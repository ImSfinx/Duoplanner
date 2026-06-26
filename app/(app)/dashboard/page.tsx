import { PlannerClient } from "@/components/duoplanner/planner-client";
import { requireUserId } from "@/lib/auth";

export default async function DashboardPage() {
  const currentUserId = await requireUserId();
  return <PlannerClient view="dashboard" currentUserId={currentUserId} />;
}

