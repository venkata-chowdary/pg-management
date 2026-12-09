"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { CalendarIcon } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatLongDate } from "@/lib/format";

const Calendar = dynamic(() => import("@/components/ui/calendar").then((module) => module.Calendar), {
  loading: () => <div className="h-[300px] w-[280px]" aria-busy="true" />,
});

export function DateField({
  id,
  name,
  value,
  onChange,
  invalid = false,
  describedBy,
  earliestDate,
}: {
  id: string;
  name: string;
  value: string;
  onChange: (isoDate: string) => void;
  invalid?: boolean;
  describedBy?: string;
  earliestDate?: string;
}) {
  const [open, setOpen] = useState(false);
  const selectedDate = value ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10))) : undefined;
  const earliest = earliestDate
    ? new Date(Number(earliestDate.slice(0, 4)), Number(earliestDate.slice(5, 7)) - 1, Number(earliestDate.slice(8, 10)))
    : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <input type="hidden" name={name} value={value} />
      <PopoverTrigger
        id={id}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className="flex h-12 w-full items-center gap-2 rounded-lg border-[1.5px] border-input bg-card px-3.5 text-left text-[15px] font-medium tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-accent aria-invalid:border-destructive"
      >
        <span className={`flex-1 ${value ? "" : "text-muted-foreground"}`}>{value ? formatLongDate(value) : "Pick a date"}</span>
        <CalendarIcon className="size-[22px] text-muted-foreground" strokeWidth={1.75} />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={selectedDate}
          defaultMonth={selectedDate ?? earliest}
          disabled={earliest ? { before: earliest } : undefined}
          captionLayout="dropdown"
          startMonth={earliest ?? new Date(2015, 0)}
          endMonth={new Date(new Date().getFullYear() + 3, 11)}
          onSelect={(picked) => {
            if (!picked) {
              return;
            }
            const month = String(picked.getMonth() + 1).padStart(2, "0");
            const day = String(picked.getDate()).padStart(2, "0");
            onChange(`${picked.getFullYear()}-${month}-${day}`);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
