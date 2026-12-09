import { Skeleton } from "@/components/ui/skeleton";

export default function SettingsLoading() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5" aria-busy="true" aria-label="Loading settings">
      <h2 className="text-[28px] leading-9 font-bold">Settings</h2>
      {[1, 4, 1, 3].map((rowCount, groupIndex) => (
        <div key={groupIndex} className="flex flex-col gap-2">
          <Skeleton className="h-[18px] w-24" />
          <div className="divide-y overflow-hidden rounded-2xl border bg-card">
            {Array.from({ length: rowCount }, (row, rowIndex) => (
              <div key={rowIndex} className="flex min-h-[72px] items-center justify-between gap-3 px-4">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-24" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
