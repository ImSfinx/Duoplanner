import { PlannerClient } from "@/components/duoplanner/planner-client";
import { requireUserId } from "@/lib/auth";

export default async function CalendarPage() {
  const currentUserId = await requireUserId();
  return <PlannerClient view="calendar" currentUserId={currentUserId} />;
}

