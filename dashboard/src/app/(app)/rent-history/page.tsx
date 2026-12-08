import Link from "next/link";
import { CalendarOffIcon, SearchXIcon, TriangleAlertIcon } from "lucide-react";

import { HistoryControls } from "@/components/history/history-controls";
import { HistoryRows } from "@/components/history/history-rows";
import { Button } from "@/components/ui/button";
import { historyPageSize, HistoryQuery, historyUrl, monthLabel, parseHistoryQuery } from "@/lib/rent-history";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getWorkspaceContext } from "@/lib/workspace";

async function loadRentHistory(workspaceId: string, query: HistoryQuery) {
  const supabase = await createSupabaseServerClient();
  const monthStart = `${query.month}-01`;
  const [totalsResult, rowsResult, tenantResult] = await Promise.all([
    supabase.rpc("rent_history_totals", {
      target_workspace_id: workspaceId,
      month_start: monthStart,
      tenant_filter: query.tenantId || null,
      search_text: query.search || null,
    }),
    supabase.rpc("rent_history", {
      target_workspace_id: workspaceId,
      month_start: monthStart,
      status_filter: query.filter,
      tenant_filter: query.tenantId || null,
      search_text: query.search || null,
      page_limit: query.limit + 1,
      page_offset: 0,
    }),
    query.tenantId
      ? supabase.from("tenants").select("full_name").eq("id", query.tenantId).maybeSingle()
      : { data: null },
  ]);

  const totals = totalsResult.data?.[0];
  if (totalsResult.error || rowsResult.error || !totals) {
    return null;
  }
  const rows = rowsResult.data ?? [];
  return {
    totals,
    rows: rows.slice(0, query.limit),
    hasMore: rows.length > query.limit,
    tenantName: tenantResult.data?.full_name ?? "",
  };
}

export default async function RentHistoryPage({ searchParams }: PageProps<"/rent-history">) {
  const context = await getWorkspaceContext();
  const query = parseHistoryQuery(await searchParams);
  const result = await loadRentHistory(context!.workspace!.id, query);
  const currentUrl = historyUrl(query);

  if (!result) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 min-[1120px]:max-w-none">
        <h2 className="text-[28px] leading-9 font-bold">Rent history</h2>
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-4 py-12 text-center">
          <TriangleAlertIcon className="size-8 text-muted-foreground" strokeWidth={1.75} />
          <p className="text-[17px] font-semibold">Could not load rent history</p>
          <p className="text-[13px] text-muted-foreground">Check your connection.</p>
          <Button render={<Link href={currentUrl} />} nativeButton={false}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const hasFilters = query.filter !== "all" || query.search !== "" || query.tenantId !== "";
  const monthIsEmpty = result.totals.all_count === 0 && !query.search && !query.tenantId;

  return (
    <div className="mx-auto w-full max-w-3xl min-[1120px]:max-w-none">
      <HistoryControls query={query} totals={result.totals} tenantName={result.tenantName}>
        {result.rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-6 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-accent text-primary">
              {monthIsEmpty ? <CalendarOffIcon className="size-[22px]" strokeWidth={1.75} /> : <SearchXIcon className="size-[22px]" strokeWidth={1.75} />}
            </div>
            <p className="text-[17px] leading-6 font-semibold">{monthIsEmpty ? `No rents due in ${monthLabel(query.month)}` : "No rents match"}</p>
            {monthIsEmpty ? (
              <p className="text-[13px] text-muted-foreground">Pick another month.</p>
            ) : hasFilters ? (
              <Button variant="outline" render={<Link href={historyUrl({ month: query.month })} />} nativeButton={false}>
                Clear filters
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <HistoryRows rows={result.rows} hasMore={result.hasMore} />
            <div className="flex flex-col items-center gap-2">
              <p className="text-[13px] text-muted-foreground tabular-nums">
                Showing {result.rows.length} of {query.filter === "all" ? result.totals.all_count : result.totals[`${query.filter}_count`]}
              </p>
              {result.hasMore ? (
                <Button
                  variant="outline"
                  size="lg"
                  className="self-stretch"
                  render={<Link href={historyUrl({ ...query, limit: query.limit + historyPageSize })} scroll={false} />}
                  nativeButton={false}
                >
                  Load more
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </HistoryControls>
    </div>
  );
}
