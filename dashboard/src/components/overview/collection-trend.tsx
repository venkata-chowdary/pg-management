"use client";

import { useState } from "react";

import { formatRupeesCompact } from "@/lib/format";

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
  const [hoveredMonth, setHoveredMonth] = useState("");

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

          <div className="relative flex h-40 items-end justify-between gap-1 pt-2" onMouseLeave={() => setHoveredMonth("")}>
            {months.map((entry, index) => {
              const dimmed = hoveredMonth !== "" && hoveredMonth !== entry.month;
              const tooltipSide = index === 0 ? "left-0" : index === months.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2";
              return (
                <div key={entry.month} className="relative flex h-full flex-1 items-end justify-center">
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredMonth(entry.month)}
                    onFocus={() => setHoveredMonth(entry.month)}
                    onBlur={() => setHoveredMonth("")}
                    onClick={() => setHoveredMonth(entry.month)}
                    aria-label={`${entry.fullLabel}: expected ${formatRupeesCompact(entry.expectedMinor)}, received ${formatRupeesCompact(entry.collectedMinor)}`}
                    className="flex h-full w-full items-end justify-center gap-1 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-accent"
                  >
                    <div
                      className={`w-full max-w-5 rounded-t-md bg-input transition-opacity ${dimmed ? "opacity-40" : ""}`}
                      style={{ height: `${(entry.expectedMinor / topMinor) * 100}%` }}
                    />
                    <div
                      className={`w-full max-w-5 rounded-t-md bg-status-paid transition-opacity ${dimmed ? "opacity-40" : ""}`}
                      style={{ height: `${(entry.collectedMinor / topMinor) * 100}%` }}
                    />
                  </button>

                  {hoveredMonth === entry.month ? (
                    <div
                      role="status"
                      className={`pointer-events-none absolute bottom-2 z-10 flex w-max min-w-44 flex-col gap-1.5 rounded-xl border bg-popover p-3 text-popover-foreground shadow-md ${tooltipSide}`}
                    >
                      <p className="text-[13px] leading-[18px] font-semibold">{entry.fullLabel}</p>
                      <p className="flex items-center justify-between gap-4 text-[13px] leading-[18px]">
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          <span className="size-2.5 rounded-sm bg-input" aria-hidden="true" />
                          Expected
                        </span>
                        <span className="font-semibold whitespace-nowrap tabular-nums">{formatRupeesCompact(entry.expectedMinor)}</span>
                      </p>
                      <p className="flex items-center justify-between gap-4 text-[13px] leading-[18px]">
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          <span className="size-2.5 rounded-sm bg-status-paid" aria-hidden="true" />
                          Received
                        </span>
                        <span className="font-semibold whitespace-nowrap tabular-nums">{formatRupeesCompact(entry.collectedMinor)}</span>
                      </p>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="mt-2 flex justify-between gap-1">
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
