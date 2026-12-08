import { getTodayIso } from "@/lib/format";

export const historyPageSize = 30;

export const historyFilters = [
  { key: "all", label: "All", countKey: "all_count" },
  { key: "paid", label: "Paid", countKey: "paid_count" },
  { key: "not_verified", label: "Not verified", countKey: "not_verified_count" },
  { key: "due", label: "Due", countKey: "due_count" },
  { key: "overdue", label: "Overdue", countKey: "overdue_count" },
] as const;

export type HistoryFilter = (typeof historyFilters)[number]["key"];

export type HistoryQuery = {
  month: string;
  filter: HistoryFilter;
  search: string;
  tenantId: string;
  limit: number;
};

const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseHistoryQuery(params: Record<string, string | string[] | undefined>): HistoryQuery {
  const read = (name: string) => (typeof params[name] === "string" ? (params[name] as string) : "");
  const requestedLimit = Number(read("limit"));
  const filter = historyFilters.find((chip) => chip.key === read("filter"));
  return {
    month: monthPattern.test(read("month")) ? read("month") : getTodayIso().slice(0, 7),
    filter: filter ? filter.key : "all",
    search: read("q").trim().slice(0, 60),
    tenantId: uuidPattern.test(read("tenant")) ? read("tenant") : "",
    limit: Number.isInteger(requestedLimit) && requestedLimit > 0 ? Math.min(requestedLimit, 300) : historyPageSize,
  };
}

export function historyUrl(query: Partial<HistoryQuery>) {
  const params = new URLSearchParams();
  if (query.month && query.month !== getTodayIso().slice(0, 7)) params.set("month", query.month);
  if (query.filter && query.filter !== "all") params.set("filter", query.filter);
  if (query.search) params.set("q", query.search);
  if (query.tenantId) params.set("tenant", query.tenantId);
  if (query.limit && query.limit > historyPageSize) params.set("limit", String(query.limit));
  return `/rent-history${params.size ? `?${params}` : ""}`;
}

export function monthLabel(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", month: "short", year: "numeric" }).format(new Date(Date.UTC(year, monthNumber - 1, 1)));
}

export function monthOptions() {
  const [year, month] = getTodayIso().slice(0, 7).split("-").map(Number);
  return Array.from({ length: 13 }, (item, index) => {
    const date = new Date(Date.UTC(year, month - 1 - index, 1));
    const value = date.toISOString().slice(0, 7);
    return { value, label: monthLabel(value) };
  });
}
