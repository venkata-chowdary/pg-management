import Link from "next/link";
import { AlertTriangleIcon, CalendarOffIcon, TriangleAlertIcon, UsersIcon } from "lucide-react";

import { CollectionTrend } from "@/components/overview/collection-trend";
import { MonthPicker } from "@/components/overview/month-picker";
import { OverviewRow, OverviewSection } from "@/components/overview/overview-list";
import { OccupancyCard } from "@/components/overview/occupancy-card";
import { RentStatusBar } from "@/components/overview/rent-status-bar";
import { QuickActions } from "@/components/overview/quick-actions";
import { Button } from "@/components/ui/button";
import { addDaysToIso, formatRupees, formatRupeesCompact, formatRupeesOrDash, formatShortDate, getTodayIso } from "@/lib/format";
import { historyUrl, monthLabel, parseHistoryQuery } from "@/lib/rent-history";
import { getSettingsOverview } from "@/lib/settings";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getWorkspaceContext } from "@/lib/workspace";

export default async function OverviewPage({ searchParams }: PageProps<"/overview">) {
  const context = await getWorkspaceContext();
  const workspaceId = context!.workspace!.id;
  const month = parseHistoryQuery(await searchParams).month;
  const monthStart = `${month}-01`;
  const supabase = await createSupabaseServerClient();

  const [selectedYear, selectedMonthNumber] = month.split("-").map(Number);
  const nextMonthStart = new Date(Date.UTC(selectedYear, selectedMonthNumber, 1)).toISOString().slice(0, 10);

  const todayIso = getTodayIso();
  const trendMonths = Array.from({ length: 6 }, (item, index) => {
    const value = new Date(Date.UTC(selectedYear, selectedMonthNumber - 1 - (5 - index), 1)).toISOString().slice(0, 7);
    return { value, label: monthLabel(value).split(" ")[0] };
  });
  const trendPromise = Promise.all(
    trendMonths.map((entry) => supabase.rpc("rent_history_totals", { target_workspace_id: workspaceId, month_start: `${entry.value}-01` })),
  );
  const [totalsResult, overdueResult, dueResult, upcomingInMonthResult, paidResult, upcomingResult, joinedResult, movedOutResult, settingsOverview] = await Promise.all([
    supabase.rpc("rent_history_totals", { target_workspace_id: workspaceId, month_start: monthStart }),
    supabase.rpc("rent_history", { target_workspace_id: workspaceId, month_start: monthStart, status_filter: "overdue", page_limit: 5 }),
    supabase.rpc("rent_history", { target_workspace_id: workspaceId, month_start: monthStart, status_filter: "due", page_limit: 5 }),
    supabase.rpc("rent_history", { target_workspace_id: workspaceId, month_start: monthStart, status_filter: "upcoming", page_limit: 5 }),
    supabase.rpc("rent_history", { target_workspace_id: workspaceId, month_start: monthStart, status_filter: "paid", page_limit: 60 }),
    supabase
      .from("tenant_list_v")
      .select("tenant_id, full_name, rent_due_amount_minor, due_date")
      .eq("workspace_id", workspaceId)
      .eq("active", true)
      .eq("display_label", "upcoming")
      .gte("due_date", todayIso)
      .lte("due_date", addDaysToIso(todayIso, 7))
      .order("due_date", { ascending: true })
      .limit(5),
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

  const trendResults = await trendPromise;
  const totals = totalsResult.data?.[0];
  const trendFailed = trendResults.some((result) => result.error);
  const loadFailed =
    totalsResult.error ||
    overdueResult.error ||
    dueResult.error ||
    upcomingInMonthResult.error ||
    paidResult.error ||
    upcomingResult.error ||
    joinedResult.error ||
    movedOutResult.error ||
    trendFailed ||
    !settingsOverview;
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
    expectedMinor: Number(trendResults[index].data?.[0]?.expected_minor ?? 0) + Number(trendResults[index].data?.[0]?.pending_minor ?? 0),
    collectedMinor: Number(trendResults[index].data?.[0]?.collected_minor ?? 0),
    verificationPendingMinor: Number(trendResults[index].data?.[0]?.not_verified_minor ?? 0),
    overdueMinor: Number(trendResults[index].data?.[0]?.overdue_minor ?? 0),
    paidCount: Number(trendResults[index].data?.[0]?.paid_count ?? 0),
    rentCount: Number(trendResults[index].data?.[0]?.all_count ?? 0) + Number(trendResults[index].data?.[0]?.pending_count ?? 0),
  }));

  const tiles = [
    { label: "Total rent", amount: formatRupeesCompact(expectedMinor), note: `${allCount} ${allCount === 1 ? "tenant" : "tenants"}`, color: "", href: historyUrl({ month }) },
    {
      label: "Received",
      amount: formatRupeesCompact(totals.collected_minor),
      note: `${totals.paid_count} ${totals.paid_count === 1 ? "tenant" : "tenants"} paid`,
      color: "text-status-paid",
      href: historyUrl({ month, filter: "paid" }),
    },
    {
      label: "Yet to collect",
      amount: formatRupeesCompact(notReceivedMinor),
      note: `${notReceivedCount} ${notReceivedCount === 1 ? "tenant" : "tenants"}`,
      color: "",
      href: historyUrl({ month, filter: totals.overdue_count > 0 ? "overdue" : "due" }),
    },
    {
      label: "Late payments",
      amount: formatRupeesCompact(totals.overdue_minor),
      note: `${totals.overdue_count} ${totals.overdue_count === 1 ? "tenant" : "tenants"} late`,
      color: totals.overdue_count > 0 ? "text-status-overdue" : "",
      href: historyUrl({ month, filter: "overdue" }),
    },
  ];

  const notReceivedRows = [...(overdueResult.data ?? []), ...(dueResult.data ?? []), ...(upcomingInMonthResult.data ?? [])].slice(0, 5);

  const recentPaid = [...(paidResult.data ?? [])]
    .sort((first, second) => `${second.paid_on ?? ""}${second.due_date}`.localeCompare(`${first.paid_on ?? ""}${first.due_date}`))
    .slice(0, 5);

  const upcomingRows = upcomingResult.data ?? [];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 min-[1120px]:max-w-none">
      {title}

      <div className="grid grid-cols-2 gap-3 min-[1120px]:grid-cols-4">
        {tiles.map((tile) => (
          <Link
            key={tile.label}
            href={tile.href}
            className="flex min-h-[88px] flex-col gap-0.5 rounded-2xl border bg-card p-4 outline-none hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-accent"
          >
            <p className="text-[13px] leading-[18px] text-muted-foreground">{tile.label}</p>
            <p className={`text-[22px] leading-7 font-bold tabular-nums ${tile.color}`}>{tile.amount}</p>
            <p className="min-h-[18px] text-[13px] leading-[18px] text-muted-foreground">{tile.note}</p>
          </Link>
        ))}
      </div>

      <RentStatusBar segments={statusSegments} percentCollected={percentCollected} notDueYetCount={pendingCount} notDueYetMinor={pendingMinor} />

      <div className="grid items-stretch gap-6 min-[1120px]:grid-cols-2">
        <CollectionTrend months={trend} selectedMonth={month} />
        <OccupancyCard
          activeCount={Number(settingsOverview.active_tenant_count)}
          limit={settingsOverview.active_tenant_limit ?? null}
          monthName={monthLabel(month).split(" ")[0]}
          joinedCount={joinedResult.count ?? 0}
          joinedNames={joinedResult.data ?? []}
          movedOutCount={movedOutResult.count ?? 0}
          movedOutNames={movedOutResult.data ?? []}
        />
      </div>

      <div className="grid items-start gap-6 min-[1120px]:grid-cols-2">
        {notReceivedRows.length > 0 ? (
          <OverviewSection
            title={`Rent not received${totals.overdue_count > 0 ? ` · ${totals.overdue_count} overdue` : ""}`}
            linkLabel="View all"
            linkHref={historyUrl({ month, filter: totals.overdue_count > 0 ? "overdue" : "due" })}
          >
            {notReceivedRows.map((rent) => (
              <OverviewRow
                key={rent.rent_due_id}
                name={rent.tenant_name}
                href={`/tenants/${rent.tenant_id}`}
                badge={rent.display_label}
                support={
                  <>
                    <span>{formatRupees(rent.amount_minor)}</span>
                    <span>Due {formatShortDate(rent.due_date)}</span>
                    {(rent.overdue_days ?? 0) > 0 ? (
                      <span className="inline-flex items-center gap-[3px] font-semibold whitespace-nowrap text-status-overdue">
                        <AlertTriangleIcon className="size-[13px]" strokeWidth={2.25} />
                        {rent.overdue_days} {rent.overdue_days === 1 ? "day" : "days"} late
                      </span>
                    ) : null}
                  </>
                }
              />
            ))}
          </OverviewSection>
        ) : (
          <section className="flex flex-col gap-2">
            <h3 className="flex min-h-11 items-center text-[17px] leading-6 font-semibold">Rent not received</h3>
            <p className="rounded-2xl border bg-card px-4 py-5 text-[15px] leading-[22px] text-muted-foreground">Every rent for this month is received or waiting to be verified.</p>
          </section>
        )}

        <section className="flex flex-col gap-2">
          {upcomingRows.length > 0 ? (
            <OverviewSection title="Upcoming rent · next 7 days" linkLabel="View all" linkHref="/tenants?filter=upcoming">
              {upcomingRows.map((tenant) => (
                <OverviewRow
                  key={tenant.tenant_id ?? ""}
                  name={tenant.full_name ?? ""}
                  href={`/tenants/${tenant.tenant_id}`}
                  badge="upcoming"
                  support={`${formatRupeesOrDash(tenant.rent_due_amount_minor)} · due ${formatShortDate(tenant.due_date ?? "")}`}
                />
              ))}
            </OverviewSection>
          ) : (
            <>
              <h3 className="flex min-h-11 items-center text-[17px] leading-6 font-semibold">Upcoming rent · next 7 days</h3>
              <p className="rounded-2xl border bg-card px-4 py-5 text-[15px] leading-[22px] text-muted-foreground">No rent is due in the next 7 days.</p>
            </>
          )}
        </section>
      </div>

      {recentPaid.length > 0 ? (
        <OverviewSection title="Recent payments" linkLabel="View all" linkHref="/payments?tab=all">
          {recentPaid.map((rent) => (
            <OverviewRow
              key={rent.rent_due_id}
              name={rent.tenant_name}
              href={`/tenants/${rent.tenant_id}`}
              badge="paid"
              support={[formatRupees(rent.amount_minor), rent.paid_on ? formatShortDate(rent.paid_on) : null, rent.source].filter(Boolean).join(" · ")}
            />
          ))}
        </OverviewSection>
      ) : (
        <section className="flex flex-col gap-2">
          <h3 className="flex min-h-11 items-center text-[17px] leading-6 font-semibold">Recent payments</h3>
          <p className="rounded-2xl border bg-card px-4 py-5 text-[15px] leading-[22px] text-muted-foreground">No rent has been received in {monthLabel(month)} yet.</p>
        </section>
      )}

      <QuickActions />
    </div>
  );
}
