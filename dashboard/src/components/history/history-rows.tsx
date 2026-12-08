import Link from "next/link";
import { AlertTriangleIcon } from "lucide-react";

import { RentStatusBadge } from "@/components/tenants/tenant-row";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatInitials, formatPeriodRange, formatRupees, formatShortDate } from "@/lib/format";
import { Database } from "@/lib/database.types";

type HistoryRow = Database["public"]["Functions"]["rent_history"]["Returns"][number];

const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatGroupDate(dueDate: string) {
  const weekday = weekdayNames[new Date(`${dueDate}T00:00:00Z`).getUTCDay()];
  return `${weekday} ${formatShortDate(dueDate)}`;
}

export function HistoryRows({ rows, hasMore }: { rows: HistoryRow[]; hasMore: boolean }) {
  const groups: { dueDate: string; rents: HistoryRow[] }[] = [];
  for (const rent of rows) {
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.dueDate === rent.due_date) {
      lastGroup.rents.push(rent);
    } else {
      groups.push({ dueDate: rent.due_date, rents: [rent] });
    }
  }

  return (
    <>
      <div className="flex flex-col gap-4 min-[1120px]:hidden">
        {groups.map((group, index) => {
          const countIsPartial = hasMore && index === groups.length - 1;
          return (
            <section key={group.dueDate} className="flex flex-col gap-2">
              <div className="flex min-h-8 items-center justify-between px-1">
                <h3 className="text-[15px] leading-6 font-semibold">{formatGroupDate(group.dueDate)}</h3>
                {countIsPartial ? null : (
                  <span className="text-[13px] text-muted-foreground tabular-nums">
                    {group.rents.length} {group.rents.length === 1 ? "rent" : "rents"}
                  </span>
                )}
              </div>
              <div className="divide-y overflow-hidden rounded-2xl border bg-card">
                {group.rents.map((rent) => {
                  const daysLate = rent.display_label === "overdue" && rent.overdue_days ? rent.overdue_days : 0;
                  return (
                    <Link
                      key={rent.rent_due_id}
                      href={`/tenants/${rent.tenant_id}`}
                      className="flex min-h-[68px] items-center gap-3 px-4 py-3 outline-none hover:bg-accent/40 focus-visible:bg-accent"
                    >
                      <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
                        {formatInitials(rent.tenant_name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] leading-[22px] font-semibold">{rent.tenant_name}</p>
                        <p className="flex flex-wrap items-center gap-x-2 text-[13px] leading-[18px] text-muted-foreground">
                          <span className="tabular-nums">
                            {rent.display_label === "not_verified" && rent.reason
                              ? `${rent.reason} · ${formatRupees(rent.amount_minor)} due`
                              : `${formatRupees(rent.amount_minor)}${rent.paid_on ? ` · Paid ${formatShortDate(rent.paid_on)}` : ""}`}
                          </span>
                          {daysLate > 0 ? (
                            <span className="inline-flex items-center gap-[3px] font-semibold whitespace-nowrap text-status-overdue">
                              <AlertTriangleIcon className="size-[13px]" strokeWidth={2.25} />
                              {daysLate} {daysLate === 1 ? "day" : "days"} late
                            </span>
                          ) : null}
                        </p>
                      </div>
                      <RentStatusBadge label={rent.display_label} />
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <div className="hidden overflow-hidden rounded-2xl border bg-card min-[1120px]:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tenant</TableHead>
              <TableHead>Rental period</TableHead>
              <TableHead>Due date</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Paid on</TableHead>
              <TableHead>Source</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((rent) => (
              <TableRow key={rent.rent_due_id} className="h-14">
                <TableCell>
                  <Link href={`/tenants/${rent.tenant_id}`} className="flex items-center gap-3 outline-none focus-visible:underline">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-[13px] font-bold text-accent-foreground">
                      {formatInitials(rent.tenant_name)}
                    </span>
                    <span className="font-semibold">{rent.tenant_name}</span>
                  </Link>
                </TableCell>
                <TableCell className="tabular-nums">{formatPeriodRange(rent.period_start, rent.period_end)}</TableCell>
                <TableCell className="tabular-nums">{formatShortDate(rent.due_date)}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{formatRupees(rent.amount_minor)}</TableCell>
                <TableCell>
                  <RentStatusBadge label={rent.display_label} />
                </TableCell>
                <TableCell className="tabular-nums">{rent.paid_on ? formatShortDate(rent.paid_on) : "–"}</TableCell>
                <TableCell>{rent.source ?? "–"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

export function HistoryRowsSkeleton() {
  return (
    <div className="divide-y overflow-hidden rounded-2xl border bg-card" aria-busy="true" aria-label="Loading rent history">
      {Array.from({ length: 6 }, (item, index) => (
        <div key={index} className="flex min-h-[68px] items-center gap-3 px-4 py-3">
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}
