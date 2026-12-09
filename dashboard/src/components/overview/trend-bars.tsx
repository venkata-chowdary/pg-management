"use client";

import { useState } from "react";

import { formatRupeesCompact } from "@/lib/format";

type TrendBarMonth = {
  month: string;
  fullLabel: string;
  expectedMinor: number;
  collectedMinor: number;
};

export function TrendBars({ months, topMinor }: { months: TrendBarMonth[]; topMinor: number }) {
  const [hoveredMonth, setHoveredMonth] = useState("");

  return (
    <div className="relative flex h-40 items-end justify-between pt-2" onMouseLeave={() => setHoveredMonth("")}>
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
                className={`grow-y w-full max-w-5 rounded-t-md bg-input transition-opacity ${dimmed ? "opacity-40" : ""}`}
                style={{ height: `${(entry.expectedMinor / topMinor) * 100}%` }}
              />
              <div
                className={`grow-y w-full max-w-5 rounded-t-md bg-status-paid transition-opacity ${dimmed ? "opacity-40" : ""}`}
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
  );
}
