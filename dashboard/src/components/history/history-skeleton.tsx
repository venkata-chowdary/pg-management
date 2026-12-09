import { HistoryRowsSkeleton } from "@/components/history/history-rows";
import { Skeleton } from "@/components/ui/skeleton";

export function RentHistorySkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading rent history">
      <div className="order-1 flex items-center gap-3">
        <h2 className="min-w-0 flex-1 text-[28px] leading-9 font-bold">Rent history</h2>
        <Skeleton className="hidden h-12 w-44 rounded-xl min-[1120px]:block" />
      </div>

      <div className="order-2 flex items-center gap-2 min-[1120px]:hidden">
        <Skeleton className="h-12 min-w-0 flex-1 rounded-xl" />
        <Skeleton className="size-11 shrink-0 rounded-xl" />
      </div>

      <div className="order-4 flex flex-col gap-4 min-[1120px]:order-3 min-[1120px]:flex-row min-[1120px]:items-center">
        <Skeleton className="hidden h-12 rounded-2xl min-[1120px]:block min-[1120px]:w-80 min-[1120px]:shrink-0" />
        <div className="-mx-4 flex gap-2 overflow-hidden px-4 md:mx-0 md:px-0">
          {[72, 80, 112, 76, 92].map((width, index) => (
            <Skeleton key={index} className="h-9 shrink-0 rounded-full" style={{ width }} />
          ))}
        </div>
      </div>

      <div className="order-5 flex flex-col gap-1.5 rounded-2xl border bg-card p-4 min-[1120px]:order-2 min-[1120px]:flex-row min-[1120px]:items-center min-[1120px]:gap-6">
        <div className="flex shrink-0 items-baseline gap-2">
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-[18px] w-20" />
        </div>
        <Skeleton className="h-2.5 w-full rounded-full min-[1120px]:flex-1" />
        <Skeleton className="h-[18px] w-52 shrink-0" />
      </div>

      <div className="order-6">
        <HistoryRowsSkeleton />
      </div>
    </div>
  );
}
