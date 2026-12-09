import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";
import { ReactNode } from "react";

import { RentStatusBadge } from "@/components/tenants/tenant-row";
import { CollectionTrendSkeleton } from "@/components/overview/collection-trend";
import { OccupancyCardSkeleton } from "@/components/overview/occupancy-card";
import { RentStatusBarSkeleton } from "@/components/overview/rent-status-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { formatInitials } from "@/lib/format";

export function OverviewSection({
  title,
  linkLabel,
  linkHref,
  children,
}: {
  title: string;
  linkLabel: string;
  linkHref: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between">
        <h3 className="text-[17px] leading-6 font-semibold">{title}</h3>
        <Link
          href={linkHref}
          className="-mr-2 inline-flex min-h-11 items-center gap-0.5 rounded-lg px-2 text-[13px] leading-[18px] font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-accent"
        >
          {linkLabel}
          <ChevronRightIcon className="size-4" />
        </Link>
      </div>
      <div className="stagger divide-y overflow-hidden rounded-2xl border bg-card">{children}</div>
    </section>
  );
}

export function OverviewRow({
  name,
  support,
  badge,
  href,
}: {
  name: string;
  support: ReactNode;
  badge: string;
  href: string;
}) {
  return (
    <Link href={href} className="flex min-h-[68px] items-center gap-3 px-4 py-3 outline-none hover-row">
      <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
        {formatInitials(name)}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] leading-[22px] font-semibold">{name}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-[13px] leading-[18px] text-muted-foreground tabular-nums">{support}</p>
      </div>
      <RentStatusBadge label={badge} />
    </Link>
  );
}

export function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading overview">
      <div className="grid grid-cols-2 gap-3 min-[1120px]:grid-cols-4">
        {Array.from({ length: 4 }, (item, index) => (
          <div key={index} className="flex min-h-[88px] flex-col gap-1.5 rounded-2xl border bg-card p-4">
            <Skeleton className="h-[18px] w-20" />
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-[18px] w-24" />
          </div>
        ))}
      </div>
      <RentStatusBarSkeleton />
      <div className="grid grid-cols-1 items-stretch gap-6 min-[1120px]:grid-cols-2">
        <CollectionTrendSkeleton />
        <OccupancyCardSkeleton />
      </div>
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
