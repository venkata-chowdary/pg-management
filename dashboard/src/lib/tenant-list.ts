import { createSupabaseServerClient } from "@/lib/supabase-server";
import { TenantFilter, tenantPageSize } from "@/lib/tenant-filters";

type Filterable<Self> = {
  filter(column: string, operator: string, value: unknown): Self;
  or(filters: string): Self;
};

function applyTenantFilter<Builder extends Filterable<Builder>>(builder: Builder, filter: TenantFilter, search: string) {
  let filtered = builder.filter("active", "eq", filter !== "inactive");
  if (filter === "paused") {
    filtered = filtered.filter("reminders_paused", "eq", true);
  } else if (filter !== "all" && filter !== "inactive") {
    filtered = filtered.filter("display_label", "eq", filter);
  }

  const cleanedSearch = search.replace(/[^\p{L}\p{N} ]/gu, "").trim();
  if (cleanedSearch) {
    const digits = cleanedSearch.replace(/\D/g, "");
    filtered = filtered.or(
      digits.length >= 3
        ? `full_name.ilike.%${cleanedSearch}%,phone.ilike.%${digits}%`
        : `full_name.ilike.%${cleanedSearch}%`
    );
  }
  return filtered;
}

export async function fetchTenantRows(workspaceId: string, filter: TenantFilter, search: string, offset: number) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await applyTenantFilter(
    supabase.from("tenant_list_v").select("*").eq("workspace_id", workspaceId),
    filter,
    search
  )
    .order("sort_rank")
    .order("due_date", { nullsFirst: false })
    .order("full_name")
    .order("tenant_id")
    .range(offset, offset + tenantPageSize - 1);

  return { rows: data ?? [], error };
}

export async function fetchGroupCounts(workspaceId: string, filter: TenantFilter, search: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await applyTenantFilter(
    supabase.from("tenant_list_v").select("display_label").eq("workspace_id", workspaceId),
    filter,
    search
  );

  const groupCounts: Record<string, number> = {};
  for (const row of data ?? []) {
    const label = String(row.display_label);
    groupCounts[label] = (groupCounts[label] ?? 0) + 1;
  }
  return groupCounts;
}
