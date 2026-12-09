import { AlertTriangleIcon } from "lucide-react";

import { OverviewRow, OverviewSection } from "@/components/overview/overview-list";
import { addDaysToIso, formatRupees, formatRupeesOrDash, formatShortDate, getTodayIso } from "@/lib/format";
import { historyUrl, monthLabel } from "@/lib/rent-history";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { Skeleton } from "@/components/ui/skeleton";

export async function OverviewRentLists({ workspaceId, month, overdueCount }: { workspaceId: string; month: string; overdueCount: number }) {
  const monthStart = `${month}-01`;
  const todayIso = getTodayIso();
  const supabase = await createSupabaseServerClient();

  const [overdueResult, dueResult, upcomingInMonthResult, paidResult, upcomingResult] = await Promise.all([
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
  ]);

  if (overdueResult.error || dueResult.error || upcomingInMonthResult.error || paidResult.error || upcomingResult.error) {
    return (
      <p className="rounded-2xl border bg-card px-4 py-5 text-[15px] leading-[22px] text-muted-foreground">
        Could not load the rent lists. Refresh to try again.
      </p>
    );
  }

  const notReceivedRows = [...(overdueResult.data ?? []), ...(dueResult.data ?? []), ...(upcomingInMonthResult.data ?? [])].slice(0, 5);

  const recentPaid = [...(paidResult.data ?? [])]
    .sort((first, second) => `${second.paid_on ?? ""}${second.due_date}`.localeCompare(`${first.paid_on ?? ""}${first.due_date}`))
    .slice(0, 5);

  const upcomingRows = upcomingResult.data ?? [];

  return (
    <>
      <div className="grid grid-cols-1 items-start gap-6 min-[1120px]:grid-cols-2">
        {notReceivedRows.length > 0 ? (
          <OverviewSection
            title={`Rent not received${overdueCount > 0 ? ` · ${overdueCount} overdue` : ""}`}
            linkLabel="View all"
            linkHref={historyUrl({ month, filter: overdueCount > 0 ? "overdue" : "due" })}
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
    </>
  );
}

export function OverviewRentListsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading rent lists">
      <div className="grid gap-6 min-[1120px]:grid-cols-2">
        {Array.from({ length: 2 }, (item, index) => (
          <div key={index} className="flex flex-col gap-2">
            <Skeleton className="h-6 w-40" />
            <div className="divide-y overflow-hidden rounded-2xl border bg-card">
              {Array.from({ length: 3 }, (row, rowIndex) => (
                <div key={rowIndex} className="flex min-h-[68px] items-center gap-3 px-4 py-3">
                  <Skeleton className="size-11 shrink-0 rounded-full" />
                  <div className="flex flex-1 flex-col gap-2">
                    <Skeleton className="h-3.5 w-1/2" />
                    <Skeleton className="h-3 w-2/3" />
                  </div>
                  <Skeleton className="h-6 w-24 rounded-full" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
