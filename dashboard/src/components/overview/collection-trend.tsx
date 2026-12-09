import { TrendBars } from "@/components/overview/trend-bars";
import { formatRupeesCompact } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";

type TrendMonth = {
  month: string;
  label: string;
  fullLabel: string;
  expectedMinor: number;
  collectedMinor: number;
  verificationPendingMinor: number;
  overdueMinor: number;
  paidCount: number;
  rentCount: number;
};

export function CollectionTrend({ months, selectedMonth }: { months: TrendMonth[]; selectedMonth: string }) {
  const largestMinor = Math.max(...months.map((entry) => entry.expectedMinor), 1);
  const roughStep = largestMinor / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const step = [1, 2, 2.5, 5, 10].map((multiplier) => multiplier * magnitude).find((candidate) => candidate >= roughStep) ?? 10 * magnitude;
  const topMinor = Math.ceil(largestMinor / step) * step;
  const ticks = Array.from({ length: Math.round(topMinor / step) + 1 }, (item, index) => topMinor - index * step);

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4">
      <div className="flex flex-col">
        <h3 className="text-[15px] leading-[22px] font-semibold">Monthly collection trend</h3>
        <p className="text-[13px] leading-[18px] text-muted-foreground">Expected and received rent, month by month</p>
      </div>

      <div className="flex gap-3">
        <div className="flex h-40 shrink-0 flex-col justify-between text-[12px] leading-4 text-muted-foreground tabular-nums" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick}>{formatRupeesCompact(tick)}</span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-2 flex h-40 flex-col justify-between" aria-hidden="true">
            {ticks.map((tick) => (
              <div key={tick} className="border-t border-dashed" />
            ))}
          </div>

          <TrendBars months={months} topMinor={topMinor} />

          <div className="mt-2 flex justify-between">
            {months.map((entry) => (
              <p
                key={entry.month}
                className={`flex-1 text-center text-[12px] leading-4 ${entry.month === selectedMonth ? "font-semibold text-foreground" : "text-muted-foreground"}`}
              >
                {entry.label}
              </p>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-5 text-[13px] leading-[18px]">
        <span className="flex items-center gap-2 whitespace-nowrap">
          <span className="size-2.5 rounded-sm bg-input" aria-hidden="true" />
          Expected
        </span>
        <span className="flex items-center gap-2 whitespace-nowrap">
          <span className="size-2.5 rounded-sm bg-status-paid" aria-hidden="true" />
          Received
        </span>
      </div>
    </section>
  );
}

export function CollectionTrendSkeleton() {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4" aria-busy="true" aria-label="Loading collection trend">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-[22px] w-48" />
        <Skeleton className="h-[18px] w-64 max-w-full" />
      </div>
      <div className="flex h-40 items-end justify-between gap-3 pt-2">
        {[60, 75, 85, 90, 92, 40].map((height, index) => (
          <Skeleton key={index} className="w-full max-w-10 rounded-t-md rounded-b-none" style={{ height: `${height}%` }} />
        ))}
      </div>
    </section>
  );
}
