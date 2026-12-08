"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { CalendarIcon, CheckIcon, ChevronDownIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { monthLabel, monthOptions } from "@/lib/rent-history";

export function MonthPicker({ month }: { month: string }) {
  const router = useRouter();
  const [isNavigating, startNavigation] = useTransition();
  const months = monthOptions();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="lg"
            aria-label={`Month: ${monthLabel(month)}`}
            disabled={isNavigating}
            className="border-input text-foreground"
          />
        }
      >
        <CalendarIcon />
        {monthLabel(month)}
        <ChevronDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 min-w-44">
        {months.map((option, index) => (
          <DropdownMenuItem
            key={option.value}
            onClick={() => startNavigation(() => router.push(index === 0 ? "/overview" : `/overview?month=${option.value}`))}
            className="min-h-11 text-sm font-semibold"
          >
            {option.label}
            {option.value === month ? <CheckIcon className="ml-auto" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
