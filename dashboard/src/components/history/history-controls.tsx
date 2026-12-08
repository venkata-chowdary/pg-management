"use client";

import { useRouter } from "next/navigation";
import { ReactNode, useEffect, useState, useTransition } from "react";
import { CalendarIcon, CheckIcon, ChevronDownIcon, SearchIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { HistoryRowsSkeleton } from "@/components/history/history-rows";
import { formatRupees } from "@/lib/format";
import { HistoryFilter, historyFilters, HistoryQuery, historyUrl, monthLabel, monthOptions } from "@/lib/rent-history";

type Totals = {
  collected_minor: number;
  expected_minor: number;
  all_count: number;
  paid_count: number;
  not_verified_count: number;
  due_count: number;
  overdue_count: number;
  not_verified_minor: number;
  open_minor: number;
  overdue_minor: number;
};

export function HistoryControls({
  query,
  totals,
  tenantName,
  children,
}: {
  query: HistoryQuery;
  totals: Totals;
  tenantName: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [searchText, setSearchText] = useState(query.search);
  const [shownSearch, setShownSearch] = useState(query.search);
  const [searchOpen, setSearchOpen] = useState(query.search !== "");
  const [isNavigating, startNavigation] = useTransition();

  const months = monthOptions();
  const percentCollected = totals.expected_minor > 0 ? Math.round((totals.collected_minor / totals.expected_minor) * 100) : 0;
  const barSegments = [
    { amount: totals.collected_minor, color: "bg-status-paid" },
    { amount: totals.not_verified_minor, color: "bg-status-not-verified" },
    { amount: totals.open_minor, color: "bg-border" },
    { amount: totals.overdue_minor, color: "bg-status-overdue" },
  ];

  if (shownSearch !== query.search) {
    setShownSearch(query.search);
    setSearchText(query.search);
    if (query.search) setSearchOpen(true);
  }

  useEffect(() => {
    if (searchText.trim() === query.search) {
      return;
    }
    const timer = setTimeout(() => {
      startNavigation(() => router.replace(historyUrl({ ...query, search: searchText.trim(), limit: undefined })));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText, query, router]);

  function show(changes: Partial<HistoryQuery>) {
    startNavigation(() => router.push(historyUrl({ ...query, limit: undefined, ...changes })));
  }

  const monthPicker = (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" size="lg" aria-label={`Month: ${monthLabel(query.month)}`} className="w-full justify-start border-input text-foreground min-[1120px]:w-auto" />}
      >
        <CalendarIcon />
        {monthLabel(query.month)}
        <ChevronDownIcon className="ml-auto" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 min-w-44">
        {months.map((month) => (
          <DropdownMenuItem key={month.value} onClick={() => show({ month: month.value })} className="min-h-11 text-sm font-semibold">
            {month.label}
            {month.value === query.month ? <CheckIcon className="ml-auto" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="order-1 flex items-center gap-3">
        <h2 className="min-w-0 flex-1 text-[28px] leading-9 font-bold">Rent history</h2>
        <div className="hidden min-[1120px]:block">{monthPicker}</div>
      </div>

      <div className="order-2 flex items-center gap-2 min-[1120px]:hidden">
        <div className="min-w-0 flex-1">{monthPicker}</div>
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Search tenant"
          aria-expanded={searchOpen}
          onClick={() => setSearchOpen((open) => !open)}
          className="size-11 shrink-0 border-input text-foreground"
        >
          <SearchIcon />
        </Button>
      </div>

      <div className="order-4 flex flex-col gap-4 min-[1120px]:order-3 min-[1120px]:flex-row min-[1120px]:items-center">
        <div className={`relative min-[1120px]:block min-[1120px]:w-80 min-[1120px]:shrink-0 ${searchOpen ? "block" : "hidden"}`}>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-[22px] -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
          <Input
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search tenant"
            aria-label="Search tenant"
            className="h-12 rounded-2xl bg-card px-11 [&::-webkit-search-cancel-button]:hidden"
          />
          {searchText ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearchText("");
                show({ search: "" });
              }}
              className="absolute top-0 right-0 flex size-12 items-center justify-center text-muted-foreground outline-none focus-visible:text-foreground"
            >
              <XIcon className="size-[18px]" />
            </button>
          ) : null}
        </div>

        {query.tenantId ? (
          <button
            type="button"
            onClick={() => show({ tenantId: "" })}
            className="inline-flex h-9 w-fit items-center gap-1.5 rounded-full border border-primary bg-accent px-3.5 text-[13px] font-semibold text-accent-foreground outline-none focus-visible:ring-3 focus-visible:ring-accent"
          >
            {tenantName || "One tenant"}
            <XIcon className="size-3.5" />
            <span className="sr-only">Show all tenants</span>
          </button>
        ) : null}

        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0 [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filter rents">
          {historyFilters.map((chip) => {
            const selected = chip.key === query.filter;
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={selected}
                onClick={() => show({ filter: chip.key as HistoryFilter })}
                className={`relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] leading-4 font-semibold tabular-nums outline-none after:absolute after:inset-x-0 after:-inset-y-1 focus-visible:ring-3 focus-visible:ring-accent ${
                  selected ? "border-primary bg-accent text-accent-foreground" : "border-border bg-card text-foreground"
                }`}
              >
                {selected ? <CheckIcon className="size-3.5" strokeWidth={2.25} /> : null}
                {chip.label} {totals[chip.countKey]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="order-5 flex flex-col gap-1.5 rounded-2xl border bg-card p-4 min-[1120px]:order-2 min-[1120px]:flex-row min-[1120px]:items-center min-[1120px]:gap-6">
        <div className="flex shrink-0 items-baseline gap-2">
          <p className="text-[22px] leading-7 font-bold tabular-nums">{formatRupees(totals.collected_minor)}</p>
          <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">of {formatRupees(totals.expected_minor)}</p>
        </div>
        <div
          role="img"
          aria-label={`${percentCollected}% collected`}
          className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted min-[1120px]:flex-1"
        >
          {barSegments
            .filter((segment) => segment.amount > 0)
            .map((segment) => (
              <div key={segment.color} className={`${segment.color} h-full`} style={{ width: `${(segment.amount / totals.expected_minor) * 100}%` }} />
            ))}
        </div>
        <p className="shrink-0 text-[13px] leading-[18px] text-muted-foreground tabular-nums">{percentCollected}% collected · counted by due date</p>
      </div>

      <div className="order-6" aria-live="polite">
        {isNavigating ? <HistoryRowsSkeleton /> : children}
      </div>
    </div>
  );
}
