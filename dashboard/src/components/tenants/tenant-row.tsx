import Link from "next/link";
import { AlertTriangleIcon, PauseIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { TenantRow } from "@/lib/tenant-filters";
import { formatInitials, formatOrdinal, formatRupees, formatShortDate } from "@/lib/format";
import { parseRentStatus, rentStatuses } from "@/lib/rent-status";

export function RentStatusBadge({ label }: { label: string | null }) {
  const status = parseRentStatus(label);
  if (status === "none") {
    return null;
  }
  return <Badge variant={status}>{rentStatuses[status].label}</Badge>;
}

export function TenantListRow({ tenant }: { tenant: TenantRow }) {
  const daysLate = tenant.active && tenant.overdue_days !== null ? Number(tenant.overdue_days) : 0;
  const rentAmount = formatRupees(tenant.current_rent_minor ?? 0);
  const supportLine =
    !tenant.active && tenant.move_out_date
      ? `Moved out ${formatShortDate(tenant.move_out_date)}`
      : daysLate > 0
        ? rentAmount
        : `${rentAmount} · due ${formatOrdinal(Number(tenant.due_day))}`;
  const isPaused = tenant.active && tenant.reminders_paused;

  return (
    <Link
      href={`/tenants/${tenant.tenant_id}`}
      className="flex min-h-[72px] items-center gap-3 px-3.5 py-3 outline-none hover:bg-accent/50 focus-visible:bg-accent"
    >
      <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
        {formatInitials(tenant.full_name ?? "")}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] leading-[22px] font-semibold">{tenant.full_name}</p>
        <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
          {supportLine}
          {daysLate > 0 ? " · " : null}
          {daysLate > 0 ? (
            <span className="inline-flex items-center gap-[3px] font-semibold whitespace-nowrap text-status-overdue">
              <AlertTriangleIcon className="size-[13px]" strokeWidth={2.25} />
              {daysLate} {daysLate === 1 ? "day" : "days"} late
            </span>
          ) : null}
          {isPaused ? " · " : null}
          {isPaused ? (
            <span className="inline-flex items-center gap-[3px] font-semibold whitespace-nowrap text-status-due">
              <PauseIcon className="size-[13px]" strokeWidth={2.25} />
              Paused
            </span>
          ) : null}
        </p>
      </div>
      <RentStatusBadge label={tenant.display_label} />
    </Link>
  );
}

export function TenantRowsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="divide-y overflow-hidden rounded-2xl border bg-card" aria-busy="true" aria-label="Loading tenants">
      {Array.from({ length: count }, (item, index) => (
        <div key={index} className="flex min-h-[72px] items-center gap-3 px-3.5 py-3">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-3/4" />
          </div>
          <Skeleton className="h-7 w-[76px] rounded-full" />
        </div>
      ))}
    </div>
  );
}
