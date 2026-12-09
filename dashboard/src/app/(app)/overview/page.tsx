import Link from "next/link";
import { Suspense } from "react";
import { CalendarOffIcon, TriangleAlertIcon, UsersIcon } from "lucide-react";

import { CollectionTrend } from "@/components/overview/collection-trend";
import { MonthPicker } from "@/components/overview/month-picker";
import { OccupancyCardSkeleton } from "@/components/overview/occupancy-card";
import { OverviewOccupancySection } from "@/components/overview/overview-occupancy-section";
import { OverviewRentLists, OverviewRentListsSkeleton } from "@/components/overview/overview-rent-lists";
import { CountUp } from "@/components/count-up";
import { RentStatusBar } from "@/components/overview/rent-status-bar";
import { QuickActions } from "@/components/overview/quick-actions";
import { Button } from "@/components/ui/button";
import { historyUrl, monthLabel, parseHistoryQuery } from "@/lib/rent-history";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getWorkspaceContext } from "@/lib/workspace";

export default async function OverviewPage({ searchParams }: PageProps<"/overview">) {
  const context = await getWorkspaceContext();
  const workspaceId = context!.workspace!.id;
  const month = parseHistoryQuery(await searchParams).month;
  const monthStart = `${month}-01`;
  const supabase = await createSupabaseServerClient();

  const [selectedYear, selectedMonthNumber] = month.split("-").map(Number);

  const trendMonths = Array.from({ length: 6 }, (item, index) => {
    const value = new Date(Date.UTC(selectedYear, selectedMonthNumber - 1 - (5 - index), 1)).toISOString().slice(0, 7);
    return { value, label: monthLabel(value).split(" ")[0] };
  });
  const trendResult = await supabase.rpc("rent_history_trend", { target_workspace_id: workspaceId, end_month: monthStart, month_count: 6 });

  const trendRows = trendResult.data ?? [];
  const totals = trendRows[trendRows.length - 1];
  const loadFailed = trendResult.error || trendRows.length !== trendMonths.length;
  if (loadFailed || !totals) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 min-[1120px]:max-w-none">
        <h2 className="text-[28px] leading-9 font-bold">Overview</h2>
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-4 py-12 text-center">
          <TriangleAlertIcon className="size-8 text-muted-foreground" strokeWidth={1.75} />
          <p className="text-[17px] font-semibold">Could not load the overview</p>
          <p className="text-[13px] text-muted-foreground">Check your connection.</p>
          <Button render={<Link href="/overview" />} nativeButton={false}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const title = (
    <div className="flex items-center gap-3">
      <h2 className="min-w-0 flex-1 text-[28px] leading-9 font-bold">Overview</h2>
      <MonthPicker month={month} />
    </div>
  );

  const pendingCount = Number(totals.pending_count);
  const pendingMinor = Number(totals.pending_minor);
  const allCount = Number(totals.all_count) + pendingCount;
  const expectedMinor = Number(totals.expected_minor) + pendingMinor;

  if (allCount === 0) {
    const { count: tenantCount } = await supabase
      .from("tenants")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("status", "active");
    const hasTenants = (tenantCount ?? 0) > 0;

    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 min-[1120px]:max-w-none">
        {title}
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-6 py-12 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-accent text-primary">
            {hasTenants ? <CalendarOffIcon className="size-[22px]" strokeWidth={1.75} /> : <UsersIcon className="size-[22px]" strokeWidth={1.75} />}
          </div>
          <p className="text-[17px] leading-6 font-semibold">{hasTenants ? `No rents due in ${monthLabel(month)}` : "No tenants yet"}</p>
          <p className="text-[13px] leading-[18px] text-muted-foreground">
            {hasTenants ? "Pick another month to see its rents." : "Add a tenant and their rent shows up here."}
          </p>
          {hasTenants ? null : (
            <Button render={<Link href="/tenants/new" />} nativeButton={false}>
              Add tenant
            </Button>
          )}
        </div>
      </div>
    );
  }

  const percentCollected = expectedMinor > 0 ? Math.round((totals.collected_minor / expectedMinor) * 100) : 0;
  const notReceivedMinor = Number(totals.open_minor) + Number(totals.overdue_minor) + pendingMinor;
  const notReceivedCount = totals.due_count + totals.upcoming_count + totals.overdue_count + pendingCount;
  const statusSegments = [
    { label: "Received", amountMinor: Number(totals.collected_minor), color: "bg-status-paid" },
    { label: "Verification pending", amountMinor: Number(totals.not_verified_minor), color: "bg-status-not-verified" },
    { label: "Yet to pay", amountMinor: Number(totals.open_minor) + pendingMinor, color: "bg-input" },
    { label: "Overdue", amountMinor: Number(totals.overdue_minor), color: "bg-status-overdue" },
  ];
  const trend = trendMonths.map((entry, index) => ({
    month: entry.value,
    label: entry.label,
    fullLabel: monthLabel(entry.value),
    expectedMinor: Number(trendRows[index].expected_minor) + Number(trendRows[index].pending_minor),
    collectedMinor: Number(trendRows[index].collected_minor),
    verificationPendingMinor: Number(trendRows[index].not_verified_minor),
    overdueMinor: Number(trendRows[index].overdue_minor),
    paidCount: Number(trendRows[index].paid_count),
    rentCount: Number(trendRows[index].all_count) + Number(trendRows[index].pending_count),
  }));

  const tiles = [
    { label: "Total rent", amount: Number(expectedMinor), note: `${allCount} ${allCount === 1 ? "tenant" : "tenants"}`, color: "", href: historyUrl({ month }) },
    {
      label: "Received",
      amount: Number(totals.collected_minor),
      note: `${totals.paid_count} ${totals.paid_count === 1 ? "tenant" : "tenants"} paid`,
      color: "text-status-paid",
      href: historyUrl({ month, filter: "paid" }),
    },
    {
      label: "Yet to collect",
      amount: Number(notReceivedMinor),
      note: `${notReceivedCount} ${notReceivedCount === 1 ? "tenant" : "tenants"}`,
      color: "",
      href: "",
    },
    {
      label: "Late payments",
      amount: Number(totals.overdue_minor),
      note: `${totals.overdue_count} ${totals.overdue_count === 1 ? "tenant" : "tenants"} late`,
      color: totals.overdue_count > 0 ? "text-status-overdue" : "",
      href: historyUrl({ month, filter: "overdue" }),
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 min-[1120px]:max-w-none">
      {title}

      <div className="grid grid-cols-2 gap-3 min-[1120px]:grid-cols-4">
        {tiles.map((tile) => {
          const content = (
            <>
              <p className="text-[13px] leading-[18px] text-muted-foreground">{tile.label}</p>
              <p className={`text-[22px] leading-7 font-bold tabular-nums ${tile.color}`}><CountUp minor={tile.amount} /></p>
              <p className="min-h-[18px] text-[13px] leading-[18px] text-muted-foreground">{tile.note}</p>
            </>
          );
          const tileClass = "flex min-h-[88px] flex-col gap-0.5 rounded-2xl border bg-card p-4";
          return tile.href ? (
            <Link key={tile.label} href={tile.href} className={`${tileClass} outline-none hover-row focus-visible:ring-3 focus-visible:ring-accent`}>
              {content}
            </Link>
          ) : (
            <div key={tile.label} className={tileClass}>
              {content}
            </div>
          );
        })}
      </div>

      <RentStatusBar segments={statusSegments} percentCollected={percentCollected} notDueYetCount={pendingCount} notDueYetMinor={pendingMinor} />

      <div className="grid grid-cols-1 items-stretch gap-6 min-[1120px]:grid-cols-2">
        <CollectionTrend months={trend} selectedMonth={month} />
        <Suspense fallback={<OccupancyCardSkeleton />}>
          <OverviewOccupancySection workspaceId={workspaceId} month={month} />
        </Suspense>
      </div>

      <Suspense fallback={<OverviewRentListsSkeleton />}>
        <OverviewRentLists workspaceId={workspaceId} month={month} overdueCount={totals.overdue_count} />
      </Suspense>

      <QuickActions />
    </div>
  );
}
