import { Database } from "@/lib/database.types";

export const tenantPageSize = 30;

export const tenantFilters = [
  { key: "all", label: "All" },
  { key: "overdue", label: "Overdue" },
  { key: "not_verified", label: "Not verified" },
  { key: "due", label: "Due" },
  { key: "upcoming", label: "Upcoming" },
  { key: "paid", label: "Paid" },
  { key: "paused", label: "Paused" },
  { key: "inactive", label: "Inactive" },
] as const;

export type TenantFilter = (typeof tenantFilters)[number]["key"];
export type TenantRow = Database["public"]["Views"]["tenant_list_v"]["Row"];

export function parseTenantFilter(value: string | undefined): TenantFilter {
  const match = tenantFilters.find((filter) => filter.key === value);
  return match ? match.key : "all";
}
