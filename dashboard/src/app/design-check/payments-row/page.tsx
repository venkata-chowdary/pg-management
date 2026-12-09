import { notFound } from "next/navigation";

import { PaymentListRow } from "@/components/payments/payment-row";

const payments = [
  {
    key: "1",
    tenantId: "t1",
    rentDueId: "d1",
    dueDate: "2026-12-05",
    tenantName: "Venkata Subbarao Gollapudi",
    amountMinor: 650000,
    line: "Amount on the screenshot does not match the rent due",
    badge: "not_verified",
    href: "#",
  },
  {
    key: "2",
    tenantId: "t2",
    rentDueId: "d2",
    dueDate: "2026-12-01",
    tenantName: "Anitha Reddy",
    amountMinor: 750000,
    line: "No reason recorded",
    badge: "not_verified",
    href: "#",
  },
  {
    key: "3",
    tenantId: "t3",
    rentDueId: "d3",
    dueDate: "2026-12-10",
    tenantName: "Ravi Teja",
    amountMinor: 600000,
    line: "Payment time could not be read",
    badge: "not_verified",
    href: "#",
  },
];

export default function PaymentsRowPreviewPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4">
      <h1 className="text-[28px] leading-9 font-bold">Payments row preview</h1>
      <div className="flex flex-col gap-2">
        <p className="text-[13px] text-muted-foreground">Not verified tab</p>
        <div className="divide-y overflow-hidden rounded-2xl border bg-card">
          {payments.map((payment) => (
            <PaymentListRow key={payment.key} payment={payment} showAction />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-[13px] text-muted-foreground">All tab</p>
        <div className="divide-y overflow-hidden rounded-2xl border bg-card">
          {payments.map((payment) => (
            <PaymentListRow key={payment.key} payment={payment} showAction={false} />
          ))}
        </div>
      </div>
    </main>
  );
}
