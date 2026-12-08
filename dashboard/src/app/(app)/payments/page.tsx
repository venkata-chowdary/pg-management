import Link from "next/link";
import { ImageIcon, TriangleAlertIcon } from "lucide-react";

import { PaymentListRow } from "@/components/payments/payment-row";
import { Button } from "@/components/ui/button";
import { loadAllScreenshots, loadNotVerified, paymentsPageSize } from "@/lib/payments";

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  const params = await searchParams;
  const tab = params.tab === "all" ? "all" : "not_verified";
  const requested = Number(params.limit);
  const limit = Number.isInteger(requested) && requested > 0 ? Math.min(requested, 300) : paymentsPageSize;

  const result = tab === "all" ? await loadAllScreenshots(limit + 1) : await loadNotVerified(limit + 1);
  const hasMore = result.rows.length > limit;
  const rows = result.rows.slice(0, limit);

  const tabLinks = [
    { key: "not_verified", label: "Not verified", href: "/payments" },
    { key: "all", label: "All", href: "/payments?tab=all" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div>
        <h2 className="text-[28px] leading-9 font-bold">Payments</h2>
        <p className="text-[13px] leading-[18px] text-muted-foreground">Screenshots sent by tenants</p>
      </div>

      <nav aria-label="Payments" className="flex gap-2">
        {tabLinks.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            aria-current={tab === item.key ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              tab === item.key ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {result.error ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-4 py-12 text-center">
          <TriangleAlertIcon className="size-8 text-muted-foreground" strokeWidth={1.75} />
          <p className="text-[17px] font-semibold">Could not load payments</p>
          <p className="text-[13px] text-muted-foreground">Check your connection.</p>
          <Button render={<Link href={tab === "all" ? "/payments?tab=all" : "/payments"} />} nativeButton={false}>
            Try again
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-4 py-12 text-center">
          <ImageIcon className="size-8 text-muted-foreground" strokeWidth={1.75} />
          <p className="text-[17px] font-semibold">
            {tab === "all" ? "No screenshots yet" : "Nothing is waiting to be verified"}
          </p>
        </div>
      ) : (
        <div className="divide-y overflow-hidden rounded-2xl border bg-card">
          {rows.map((payment) => (
            <PaymentListRow key={payment.key} payment={payment} />
          ))}
        </div>
      )}

      {hasMore ? (
        <Button
          variant="outline"
          size="lg"
          render={<Link href={`/payments?${tab === "all" ? "tab=all&" : ""}limit=${limit + paymentsPageSize}`} scroll={false} />}
          nativeButton={false}
        >
          Load more
        </Button>
      ) : null}
    </div>
  );
}
