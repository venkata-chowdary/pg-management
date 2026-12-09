import Link from "next/link";

import { MarkAsPaidButton } from "@/components/payments/mark-as-paid-button";
import { RentStatusBadge } from "@/components/tenants/tenant-row";
import { Skeleton } from "@/components/ui/skeleton";
import { formatInitials, formatRupees, formatShortDate } from "@/lib/format";
import { PaymentQueueRow } from "@/lib/payments";

export function PaymentListRow({
  payment,
  showAction,
}: {
  payment: PaymentQueueRow;
  showAction: boolean;
}) {
  const canMarkPaid =
    showAction && payment.rentDueId && payment.badge === "not_verified";

  return (
    <div className="flex flex-col sm:min-h-[68px] sm:flex-row sm:items-center sm:gap-2 sm:pr-4">
      <Link
        href={payment.href}
        className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3 py-3 pr-4 pl-4 outline-none sm:pr-0 hover-row"
      >
        <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
          {formatInitials(payment.tenantName)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] leading-[22px] font-semibold">
            {payment.tenantName}
          </p>
          <p className="truncate text-[13px] leading-[18px] text-muted-foreground">
            {payment.amountMinor
              ? `${formatRupees(payment.amountMinor)} · `
              : ""}
            {payment.line}
          </p>
        </div>
        {payment.badge ? <RentStatusBadge label={payment.badge} /> : null}
      </Link>
      {canMarkPaid ? (
        <div className="pr-4 pb-3 pl-[72px] sm:p-0">
          <MarkAsPaidButton
            compact
            rentDueId={payment.rentDueId}
            tenantId={payment.tenantId}
            tenantName={payment.tenantName}
            amountText={formatRupees(payment.amountMinor)}
            dueDateText={
              payment.dueDate ? formatShortDate(payment.dueDate) : undefined
            }
          />
        </div>
      ) : null}
    </div>
  );
}

export function PaymentRowsSkeleton() {
  return (
    <div
      className="divide-y overflow-hidden rounded-2xl border bg-card"
      aria-busy="true"
      aria-label="Loading payments"
    >
      {Array.from({ length: 5 }, (item, index) => (
        <div
          key={index}
          className="flex min-h-[68px] items-center gap-3 px-4 py-3"
        >
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <Skeleton className="h-6 w-24 rounded-full" />
        </div>
      ))}
    </div>
  );
}
