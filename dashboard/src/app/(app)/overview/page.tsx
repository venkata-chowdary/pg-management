import Link from "next/link";
import { AlertTriangleIcon, CalendarOffIcon, CheckIcon, ClockIcon, EyeIcon, TriangleAlertIcon, UsersIcon } from "lucide-react";

import { MonthPicker } from "@/components/overview/month-picker";
import { OverviewRow, OverviewSection } from "@/components/overview/overview-list";
import { StatusDonut } from "@/components/overview/status-donut";
import { TenantMovement } from "@/components/overview/tenant-movement";
import { Button } from "@/components/ui/button";
import { formatRupees, formatShortDate } from "@/lib/format";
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

  const [totalsResult, overdueResult, notVerifiedResult, paidResult, upcomingResult, joinedResult, movedOutResult, settingsOverview] = await Promise.all([
    supabase.rpc("rent_history_totals", { target_workspace_id: workspaceId, month_start: monthStart }),
    supabase.rpc("rent_history", { target_workspace_id: workspaceId, month_start: monthStart, status_filter: "overdue", page_limit: 3 }),
    supabase.rpc("rent_history", { target_workspace_id: workspaceId, month_start: monthStart, status_filter: "not_verified", page_limit: 3 }),
    supabase.rpc("rent_history", { target_workspace_id: workspaceId, month_start: monthStart, status_filter: "paid", page_limit: 60 }),
    supabase
      .from("tenant_list_v")
      .select("tenant_id, full_name, rent_due_amount_minor, due_date")
      .eq("active", true)
      .eq("display_label", "upcoming")
      .order("due_date", { ascending: true })
      .limit(3),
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

  const totals = totalsResult.data?.[0];
  if (totalsResult.error || overdueResult.error || notVerifiedResult.error || paidResult.error || !totals) {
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

  if (totals.all_count === 0) {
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
            <Button render={<Link href="/tenants" />} nativeButton={false}>
              Add tenant
            </Button>
          )}
        </div>
      </div>
    );
  }

  const percentCollected = totals.expected_minor > 0 ? Math.round((totals.collected_minor / totals.expected_minor) * 100) : 0;
  const toCollectMinor = totals.expected_minor - totals.collected_minor;
  const donutSegments = [
    { label: "Paid", count: totals.paid_count, amountMinor: Number(totals.collected_minor), color: "bg-status-paid", strokeColor: "stroke-status-paid", Icon: CheckIcon },
    { label: "Not verified", count: totals.not_verified_count, amountMinor: Number(totals.not_verified_minor), color: "bg-status-not-verified", strokeColor: "stroke-status-not-verified", Icon: EyeIcon },
    { label: "Yet to pay", count: totals.due_count + totals.upcoming_count, amountMinor: Number(totals.open_minor), color: "bg-input", strokeColor: "stroke-input", Icon: ClockIcon },
    { label: "Overdue", count: totals.overdue_count, amountMinor: Number(totals.overdue_minor), color: "bg-status-overdue", strokeColor: "stroke-status-overdue", Icon: AlertTriangleIcon },
  ];


  const tiles = [
    { label: "Expected", amount: formatRupees(totals.expected_minor), note: "", color: "", href: "" },
    {
      label: "Collected",
      amount: formatRupees(totals.collected_minor),
      note: `${totals.paid_count} paid`,
      color: "text-status-paid",
      href: historyUrl({ month, filter: "paid" }),
    },
    { label: "To collect", amount: formatRupees(toCollectMinor), note: "", color: "", href: "" },
    {
      label: "Overdue",
      amount: formatRupees(totals.overdue_minor),
      note: `${totals.overdue_count} ${totals.overdue_count === 1 ? "tenant" : "tenants"}`,
      color: totals.overdue_count > 0 ? "text-status-overdue" : "",
      href: historyUrl({ month, filter: "overdue" }),
    },
  ];

  const attentionRows = [
    ...(overdueResult.data ?? []).map((rent) => ({
      key: rent.rent_due_id,
      name: rent.tenant_name,
      badge: "overdue",
      href: `/tenants/${rent.tenant_id}`,
      daysLate: rent.overdue_days ?? 0,
      amountMinor: rent.amount_minor,
    })),
    ...(notVerifiedResult.data ?? []).map((rent) => ({
      key: rent.rent_due_id,
      name: rent.tenant_name,
      badge: "not_verified",
      href: `/payments/${rent.rent_due_id}`,
      daysLate: 0,
      amountMinor: rent.amount_minor,
    })),
  ].slice(0, 4);
  const attentionTotal = totals.overdue_count + totals.not_verified_count;
  const attentionLink = totals.overdue_count > 0 ? historyUrl({ month, filter: "overdue" }) : historyUrl({ month, filter: "not_verified" });

  const recentPaid = [...(paidResult.data ?? [])]
    .sort((first, second) => `${second.paid_on ?? ""}${second.due_date}`.localeCompare(`${first.paid_on ?? ""}${first.due_date}`))
    .slice(0, 3);

  const upcomingRows = upcomingResult.data ?? [];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 min-[1120px]:max-w-none">
      {title}

      <div className="grid grid-cols-2 gap-3 min-[1120px]:grid-cols-4">
        {tiles.map((tile) => {
          const content = (
            <>
              <p className="text-[13px] leading-[18px] text-muted-foreground">{tile.label}</p>
              <p className={`text-[22px] leading-7 font-bold tabular-nums ${tile.color}`}>{tile.amount}</p>
              <p className="min-h-[18px] text-[13px] leading-[18px] text-muted-foreground">{tile.note}</p>
            </>
          );
          const tileClass = "flex min-h-[88px] flex-col gap-0.5 rounded-2xl border bg-card p-4";
          return tile.href ? (
            <Link key={tile.label} href={tile.href} className={`${tileClass} outline-none hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-accent`}>
              {content}
            </Link>
          ) : (
            <div key={tile.label} className={tileClass}>
              {content}
            </div>
          );
        })}
      </div>

      <div className="grid items-stretch gap-6 min-[1120px]:grid-cols-2">
        <StatusDonut segments={donutSegments} percentCollected={percentCollected} />
        <TenantMovement
          activeCount={Number(settingsOverview?.active_tenant_count ?? 0)}
          limit={settingsOverview?.active_tenant_limit ?? null}
          monthName={monthLabel(month).split(" ")[0]}
          joinedCount={joinedResult.count ?? 0}
          joinedNames={joinedResult.data ?? []}
          movedOutCount={movedOutResult.count ?? 0}
          movedOutNames={movedOutResult.data ?? []}
        />
      </div>

      <div className="grid items-start gap-6 min-[1120px]:grid-cols-2">
        {attentionRows.length > 0 ? (
          <OverviewSection title="Needs your attention" linkLabel={`All ${attentionTotal}`} linkHref={attentionLink}>
            {attentionRows.map((row) => (
              <OverviewRow
                key={row.key}
                name={row.name}
                href={row.href}
                badge={row.badge}
                support={
                  <>
                    <span>{formatRupees(row.amountMinor)}</span>
                    {row.daysLate > 0 ? (
                      <span className="inline-flex items-center gap-[3px] font-semibold whitespace-nowrap text-status-overdue">
                        <AlertTriangleIcon className="size-[13px]" strokeWidth={2.25} />
                        {row.daysLate} {row.daysLate === 1 ? "day" : "days"} late
                      </span>
                    ) : null}
                  </>
                }
              />
            ))}
          </OverviewSection>
        ) : (
          <section className="flex flex-col gap-2">
            <h3 className="flex min-h-11 items-center text-[17px] leading-6 font-semibold">Needs your attention</h3>
            <p className="rounded-2xl border bg-card px-4 py-5 text-[15px] leading-[22px] text-muted-foreground">Nothing is overdue or waiting to be verified.</p>
          </section>
        )}

        {recentPaid.length > 0 ? (
          <OverviewSection title="Recent payments" linkLabel="History" linkHref={historyUrl({ month, filter: "paid" })}>
            {recentPaid.map((rent) => (
              <OverviewRow
                key={rent.rent_due_id}
                name={rent.tenant_name}
                href={`/tenants/${rent.tenant_id}`}
                badge="paid"
                support={[formatRupees(rent.amount_minor), rent.source, rent.paid_on ? formatShortDate(rent.paid_on) : null].filter(Boolean).join(" · ")}
              />
            ))}
          </OverviewSection>
        ) : null}

        {upcomingRows.length > 0 ? (
          <OverviewSection title="Coming up" linkLabel="Tenants" linkHref="/tenants?filter=upcoming">
            {upcomingRows.map((tenant) => (
              <OverviewRow
                key={tenant.tenant_id ?? ""}
                name={tenant.full_name ?? ""}
                href={`/tenants/${tenant.tenant_id}`}
                badge="upcoming"
                support={`${formatRupees(tenant.rent_due_amount_minor ?? 0)} · due ${formatShortDate(tenant.due_date ?? "")}`}
              />
            ))}
          </OverviewSection>
        ) : null}
      </div>
    </div>
  );
}
