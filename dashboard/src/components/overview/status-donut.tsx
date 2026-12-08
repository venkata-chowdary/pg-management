import { formatRupees } from "@/lib/format";

type DonutSegment = {
  label: string;
  count: number;
  amountMinor: number;
  color: string;
  strokeColor: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
};

export function StatusDonut({ segments, percentCollected }: { segments: DonutSegment[]; percentCollected: number }) {
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const totalMinor = segments.reduce((sum, segment) => sum + segment.amountMinor, 0);
  const visibleSegments = segments.filter((segment) => segment.amountMinor > 0);
  const gap = visibleSegments.length > 1 ? 2 : 0;
  let usedLength = 0;

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] leading-[22px] font-semibold">Rent this month</h3>
        <p className="text-[13px] leading-[18px] text-muted-foreground">Counted by due date</p>
      </div>

      <div className="flex items-center gap-5">
        <div className="relative size-32 shrink-0" role="img" aria-label={`${percentCollected}% of the rent is collected`}>
          <svg viewBox="0 0 120 120" className="size-full -rotate-90">
            <circle cx="60" cy="60" r={radius} fill="none" strokeWidth="14" className="stroke-muted" />
            {visibleSegments.map((segment) => {
              const segmentLength = (segment.amountMinor / totalMinor) * circumference;
              const offset = usedLength;
              usedLength += segmentLength;
              return (
                <circle
                  key={segment.label}
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  strokeWidth="14"
                  className={segment.strokeColor}
                  strokeDasharray={`${Math.max(segmentLength - gap, 0.5)} ${circumference}`}
                  strokeDashoffset={-offset}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <p className="text-[22px] leading-7 font-bold tabular-nums">{percentCollected}%</p>
            <p className="text-[12px] leading-4 text-muted-foreground">collected</p>
          </div>
        </div>

        <ul className="flex min-w-0 flex-1 flex-col gap-2.5">
          {segments.map((segment) => (
            <li key={segment.label} className="flex items-start gap-2">
              <span className={`mt-1 size-2.5 shrink-0 rounded-sm ${segment.color}`} aria-hidden="true" />
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[13px] leading-[18px] font-semibold">
                  <segment.Icon className="size-[13px]" strokeWidth={2.25} />
                  {segment.label} {segment.count}
                </p>
                <p className="text-[12px] leading-4 text-muted-foreground tabular-nums">{formatRupees(segment.amountMinor)}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
