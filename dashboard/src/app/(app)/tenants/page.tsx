import { TenantsView } from "@/components/tenants/tenants-view";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { parseTenantFilter } from "@/lib/tenant-filters";
import { fetchGroupCounts, fetchTenantRows } from "@/lib/tenant-list";
import { getWorkspaceContext } from "@/lib/workspace";

export default async function TenantsPage({ searchParams }: PageProps<"/tenants">) {
  const context = await getWorkspaceContext();
  const { filter: filterParam, q: searchParam } = await searchParams;
  const filter = parseTenantFilter(typeof filterParam === "string" ? filterParam : undefined);
  const search = typeof searchParam === "string" ? searchParam.trim() : "";
  const workspaceId = context!.workspace!.id;

  const supabase = await createSupabaseServerClient();
  const [countsResult, rowsResult, groupCounts] = await Promise.all([
    supabase.rpc("tenant_counts", { target_workspace_id: workspaceId }),
    fetchTenantRows(workspaceId, filter, search, 0),
    fetchGroupCounts(workspaceId, filter, search),
  ]);

  const counts = countsResult.data?.[0];
  if (!counts || rowsResult.error) {
    return (
      <p className="mx-auto max-w-3xl text-sm text-destructive">Could not load tenants. Refresh the page to try again.</p>
    );
  }

  return (
    <TenantsView
      key={`${filter}|${search}`}
      counts={counts}
      filter={filter}
      search={search}
      initialRows={rowsResult.rows}
      groupCounts={groupCounts}
    />
  );
}
