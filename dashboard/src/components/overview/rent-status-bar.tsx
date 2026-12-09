import { formatRupeesCompact } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";

type StatusSegment = {
  label: string;
  amountMinor: number;
  color: string;
};

export function RentStatusBar({
  segments,
  percentCollected,
  notDueYetCount,
  notDueYetMinor,
}: {
  segments: StatusSegment[];
  percentCollected: number;
  notDueYetCount: number;
  notDueYetMinor: number;
}) {
  const totalMinor = segments.reduce((sum, segment) => sum + segment.amountMinor, 0);

  return (
    <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] leading-[22px] font-semibold">Rent this month</h3>
        <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">{percentCollected}% received</p>
      </div>

      <div role="img" aria-label={`${percentCollected}% of the rent is received`} className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-muted">
        {segments
          .filter((segment) => segment.amountMinor > 0)
          .map((segment) => (
            <div key={segment.label} className={`${segment.color} grow-x`} style={{ width: `${(segment.amountMinor / totalMinor) * 100}%` }} />
          ))}
      </div>

      <ul className="grid grid-cols-2 gap-x-4 gap-y-2 min-[1120px]:grid-cols-4">
        {segments.map((segment) => (
          <li key={segment.label} className="flex items-start gap-2">
            <span className={`mt-1 size-2.5 shrink-0 rounded-sm ${segment.color}`} aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[13px] leading-[18px] font-semibold">
                {segment.label} · {totalMinor > 0 ? Math.round((segment.amountMinor / totalMinor) * 100) : 0}%
              </p>
            </div>
          </li>
        ))}
      </ul>

      {notDueYetCount > 0 ? (
        <p className="text-[13px] leading-[18px] text-muted-foreground">
          Includes {formatRupeesCompact(notDueYetMinor)} from {notDueYetCount} {notDueYetCount === 1 ? "tenant" : "tenants"} whose rent is not due yet.
        </p>
      ) : null}
    </section>
  );
}

export function RentStatusBarSkeleton() {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4" aria-busy="true" aria-label="Loading rent this month">
      <div className="flex items-baseline justify-between gap-3">
        <Skeleton className="h-[22px] w-36" />
        <Skeleton className="h-[18px] w-24" />
      </div>
      <Skeleton className="h-3 w-full rounded-full" />
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 min-[1120px]:grid-cols-4">
        {Array.from({ length: 4 }, (item, index) => (
          <Skeleton key={index} className="h-[18px] w-3/4" />
        ))}
      </div>
    </section>
  );
}
