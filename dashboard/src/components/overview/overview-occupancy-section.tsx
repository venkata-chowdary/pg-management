import { OccupancyCard } from "@/components/overview/occupancy-card";
import { monthLabel } from "@/lib/rent-history";
import { getSettingsOverview } from "@/lib/settings";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function OverviewOccupancySection({ workspaceId, month }: { workspaceId: string; month: string }) {
  const monthStart = `${month}-01`;
  const [selectedYear, selectedMonthNumber] = month.split("-").map(Number);
  const nextMonthStart = new Date(Date.UTC(selectedYear, selectedMonthNumber, 1)).toISOString().slice(0, 10);
  const supabase = await createSupabaseServerClient();

  const [joinedResult, movedOutResult, settingsOverview] = await Promise.all([
    supabase
      .from("tenants")
      .select("id, full_name", { count: "exact" })
      .eq("workspace_id", workspaceId)
      .gte("move_in_date", monthStart)
      .lt("move_in_date", nextMonthStart)
      .order("move_in_date", { ascending: false })
      .limit(3),
    supabase
      .from("tenants")
      .select("id, full_name", { count: "exact" })
      .eq("workspace_id", workspaceId)
      .gte("move_out_date", monthStart)
      .lt("move_out_date", nextMonthStart)
      .order("move_out_date", { ascending: false })
      .limit(3),
    getSettingsOverview(),
  ]);

  if (!settingsOverview) {
    return (
      <section className="flex flex-col gap-2 rounded-2xl border bg-card p-4">
        <p className="text-[15px] leading-[22px] text-muted-foreground">Could not load occupancy. Refresh to try again.</p>
      </section>
    );
  }

  return (
    <OccupancyCard
      activeCount={Number(settingsOverview.active_tenant_count)}
      limit={settingsOverview.active_tenant_limit ?? null}
      monthName={monthLabel(month).split(" ")[0]}
      joinedCount={joinedResult.count ?? 0}
      joinedNames={joinedResult.data ?? []}
      movedOutCount={movedOutResult.count ?? 0}
      movedOutNames={movedOutResult.data ?? []}
    />
  );
}
