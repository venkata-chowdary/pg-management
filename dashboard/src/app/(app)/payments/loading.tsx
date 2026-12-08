import { PaymentRowsSkeleton } from "@/components/payments/payment-row";
import { Skeleton } from "@/components/ui/skeleton";

export default function PaymentsLoading() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div>
        <h2 className="text-[28px] leading-9 font-bold">Payments</h2>
        <p className="text-[13px] leading-[18px] text-muted-foreground">Loading</p>
      </div>
      <Skeleton className="h-9 w-48 rounded-full" />
      <PaymentRowsSkeleton />
    </div>
  );
}
