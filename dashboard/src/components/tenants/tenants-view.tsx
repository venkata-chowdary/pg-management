"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { AlertTriangleIcon, CalendarIcon, CheckIcon, ClockIcon, EyeIcon, PlusIcon, SearchIcon, UsersIcon, XIcon } from "lucide-react";

import { loadMoreTenantsAction } from "@/app/tenant-actions";
import { TenantListRow, TenantRowsSkeleton } from "@/components/tenants/tenant-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseRentStatus, rentStatuses } from "@/lib/rent-status";
import { TenantFilter, tenantFilters, tenantPageSize, TenantRow } from "@/lib/tenant-filters";

type TenantCounts = {
  all_active: number;
  overdue: number;
  due: number;
  upcoming: number;
  not_verified: number;
  paid: number;
  paused: number;
  inactive: number;
  active_tenant_limit: number | null;
};

const groupTones = {
  overdue: { icon: AlertTriangleIcon, tone: "text-status-overdue" },
  not_verified: { icon: EyeIcon, tone: "text-status-not-verified" },
  due: { icon: ClockIcon, tone: "text-status-due" },
  upcoming: { icon: CalendarIcon, tone: "text-muted-foreground" },
  paid: { icon: CheckIcon, tone: "text-status-paid" },
  none: { icon: CalendarIcon, tone: "text-muted-foreground" },
  inactive: { icon: UsersIcon, tone: "text-muted-foreground" },
} as const;

export function TenantsView({
  counts,
  filter,
  search,
  initialRows,
  groupCounts,
}: {
  counts: TenantCounts;
  filter: TenantFilter;
  search: string;
  initialRows: TenantRow[];
  groupCounts: Record<string, number>;
}) {
  const router = useRouter();
  const [searchText, setSearchText] = useState(search);
  const [rows, setRows] = useState(initialRows);
  const [loadError, setLoadError] = useState("");
  const [isNavigating, startNavigation] = useTransition();
  const [isLoadingMore, startLoadingMore] = useTransition();

  const totalMatching = Object.values(groupCounts).reduce((sum, count) => sum + count, 0);
  const limit = counts.active_tenant_limit;
  const limitReached = limit !== null && counts.all_active >= limit;
  const hasNoTenants = counts.all_active === 0 && counts.inactive === 0 && !search;

  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);

  useEffect(() => {
    if (searchText.trim() === search) {
      return;
    }
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("filter", filter);
      if (searchText.trim()) params.set("q", searchText.trim());
      startNavigation(() => router.replace(`/tenants${params.size ? `?${params}` : ""}`));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText, search, filter, router]);

  function showFilter(nextFilter: TenantFilter, nextSearch: string) {
    const params = new URLSearchParams();
    if (nextFilter !== "all") params.set("filter", nextFilter);
    if (nextSearch) params.set("q", nextSearch);
    setSearchText(nextSearch);
    startNavigation(() => router.replace(`/tenants${params.size ? `?${params}` : ""}`));
  }

  function loadMore() {
    startLoadingMore(async () => {
      const result = await loadMoreTenantsAction(filter, search, rows.length);
      setLoadError(result.error);
      if (!result.error) {
        setRows((current) => [...current, ...result.rows]);
      }
    });
  }

  const groups: { label: string; tenants: TenantRow[] }[] = [];
  for (const tenant of rows) {
    const label = String(tenant.display_label);
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.label === label) {
      lastGroup.tenants.push(tenant);
    } else {
      groups.push({ label, tenants: [tenant] });
    }
  }

  const addTenantButton = limitReached ? (
    <Button size="lg" disabled>
      <PlusIcon />
      Add tenant
    </Button>
  ) : (
    <Button size="lg" render={<Link href="/tenants/new" />} nativeButton={false}>
      <PlusIcon />
      Add tenant
    </Button>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[28px] leading-9 font-bold">Tenants</h2>
          <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
            {counts.all_active} active{counts.inactive > 0 ? ` · ${counts.inactive} inactive` : ""}
          </p>
        </div>
        {hasNoTenants ? null : addTenantButton}
      </div>

      {limitReached ? (
        <div className="flex gap-3 rounded-2xl bg-warning-soft p-3.5 text-warning">
          <AlertTriangleIcon className="mt-px size-[22px] shrink-0" strokeWidth={1.75} />
          <div>
            <p className="text-sm leading-5 font-semibold">
              {counts.all_active} of {limit} tenants used
            </p>
            <p className="text-[13px] leading-[18px]">Mark a moved-out tenant inactive to add more.</p>
          </div>
        </div>
      ) : null}

      {hasNoTenants ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-6 py-16 text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-accent text-primary">
            <UsersIcon className="size-[26px]" strokeWidth={1.75} />
          </div>
          <p className="text-[17px] leading-6 font-semibold">No tenants yet</p>
          <Button size="lg" className="self-stretch sm:self-center" render={<Link href="/tenants/new" />} nativeButton={false}>
            <PlusIcon />
            Add tenant
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-[22px] -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
              <Input
                type="search"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search name or phone"
                aria-label="Search name or phone"
                className="h-12 rounded-2xl bg-card px-11 [&::-webkit-search-cancel-button]:hidden"
              />
              {searchText ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => showFilter(filter, "")}
                  className="absolute top-0 right-0 flex size-12 items-center justify-center text-muted-foreground outline-none focus-visible:text-foreground"
                >
                  <XIcon className="size-[18px]" />
                </button>
              ) : null}
            </div>

            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0 [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filter tenants">
              {tenantFilters.map((chip) => {
                const selected = chip.key === filter;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => showFilter(chip.key, searchText.trim())}
                    className={`relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] leading-4 font-semibold tabular-nums outline-none after:absolute after:inset-x-0 after:-inset-y-1 focus-visible:ring-3 focus-visible:ring-accent ${
                      selected ? "border-primary bg-accent text-accent-foreground" : "border-border bg-card text-foreground"
                    }`}
                  >
                    {selected ? <CheckIcon className="size-3.5" strokeWidth={2.25} /> : null}
                    {chip.label} {counts[chip.key === "all" ? "all_active" : chip.key]}
                  </button>
                );
              })}
            </div>
          </div>

          <div aria-live="polite">
            {isNavigating ? (
              <TenantRowsSkeleton />
            ) : rows.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-6 py-12 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-accent text-primary">
                  <SearchIcon className="size-[22px]" strokeWidth={1.75} />
                </div>
                <p className="text-[17px] leading-6 font-semibold">{search ? "No tenant found" : "No tenants here"}</p>
                <Button variant="outline" onClick={() => showFilter(search ? filter : "all", "")}>
                  {search ? "Clear search" : "Show all"}
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {groups.map((group, index) => {
                  const status = parseRentStatus(group.label);
                  const GroupIcon = groupTones[status].icon;
                  return (
                    <section key={`${group.label}-${index}`} className="flex flex-col gap-2">
                      <div className="flex min-h-8 items-center justify-between px-1">
                        <h3 className={`flex items-center gap-1.5 text-[15px] leading-6 font-semibold ${groupTones[status].tone}`}>
                          <GroupIcon className="size-4" strokeWidth={2.25} />
                          {rentStatuses[status].label}
                        </h3>
                        <span className="text-[13px] text-muted-foreground tabular-nums">{groupCounts[group.label] ?? group.tenants.length}</span>
                      </div>
                      <div className="divide-y overflow-hidden rounded-2xl border bg-card">
                        {group.tenants.map((tenant) => (
                          <TenantListRow key={tenant.tenant_id} tenant={tenant} />
                        ))}
                      </div>
                    </section>
                  );
                })}
                {loadError ? <p className="text-sm text-destructive">{loadError}</p> : null}
                {rows.length < totalMatching ? (
                  <Button variant="outline" size="lg" onClick={loadMore} disabled={isLoadingMore}>
                    {isLoadingMore ? "Loading" : `Load ${Math.min(tenantPageSize, totalMatching - rows.length)} more`}
                  </Button>
                ) : null}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
