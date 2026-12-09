import Link from "next/link";
import { UserMinusIcon, UserPlusIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

type TenantName = { id: string; full_name: string };

export function OccupancyCard({
  activeCount,
  limit,
  monthName,
  joinedCount,
  joinedNames,
  movedOutCount,
  movedOutNames,
}: {
  activeCount: number;
  limit: number | null;
  monthName: string;
  joinedCount: number;
  joinedNames: TenantName[];
  movedOutCount: number;
  movedOutNames: TenantName[];
}) {
  const occupiedPercent = limit ? Math.min(Math.round((activeCount / limit) * 100), 100) : 0;
  const metrics = [
    { label: "Total tenants", value: limit ?? "No limit" },
    { label: "Active tenants", value: activeCount },
    { label: "Vacant slots", value: limit ? Math.max(limit - activeCount, 0) : "-" },
  ];
  const movements = [
    { label: "Joined", count: joinedCount, names: joinedNames, Icon: UserPlusIcon, tone: "text-status-paid", soft: "bg-status-paid-soft" },
    { label: "Moved out", count: movedOutCount, names: movedOutNames, Icon: UserMinusIcon, tone: "text-status-due", soft: "bg-muted" },
  ];

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] leading-[22px] font-semibold">PG occupancy</h3>
        <Link href="/tenants" className="-mr-2 inline-flex min-h-11 items-center rounded-lg px-2 text-[13px] leading-[18px] font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-accent">
          See all
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {metrics.map((metric) => (
          <div key={metric.label} className="flex flex-col">
            <p className="text-[22px] leading-7 font-bold tabular-nums">{metric.value}</p>
            <p className="text-[13px] leading-[18px] text-muted-foreground">{metric.label}</p>
          </div>
        ))}
      </div>

      {limit ? (
        <div className="flex flex-col gap-1.5">
          <div role="img" aria-label={`${occupiedPercent}% of the plan slots are filled`} className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="grow-x h-full rounded-full bg-primary" style={{ width: `${occupiedPercent}%` }} />
          </div>
          <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">{occupiedPercent}% filled</p>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        {movements.map((movement) => (
          <div key={movement.label} className="flex flex-col gap-2 rounded-xl border p-3">
            <div className="flex items-center gap-2">
              <span className={`flex size-8 shrink-0 items-center justify-center rounded-full ${movement.soft} ${movement.tone}`}>
                <movement.Icon className="size-4" strokeWidth={2} />
              </span>
              <p className="text-[22px] leading-7 font-bold tabular-nums">{movement.count}</p>
            </div>
            <p className="text-[13px] leading-[18px] font-semibold">
              {movement.label} in {monthName}
            </p>
            {movement.names.length > 0 ? (
              <ul className="flex flex-col text-[13px] leading-[18px]">
                {movement.names.map((tenant) => (
                  <li key={tenant.id} className="truncate">
                    <Link href={`/tenants/${tenant.id}`} className="inline-flex min-h-11 max-w-full items-center truncate text-muted-foreground hover:text-foreground">
                      {tenant.full_name}
                    </Link>
                  </li>
                ))}
                {movement.count > movement.names.length ? (
                  <li className="text-muted-foreground">+{movement.count - movement.names.length} more</li>
                ) : null}
              </ul>
            ) : (
              <p className="text-[13px] leading-[18px] text-muted-foreground">Nobody</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function OccupancyCardSkeleton() {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4" aria-busy="true" aria-label="Loading PG occupancy">
      <Skeleton className="h-[22px] w-32" />
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }, (item, index) => (
          <Skeleton key={index} className="h-12 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-2.5 w-full rounded-full" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
    </section>
  );
}
