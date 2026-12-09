import Link from "next/link";
import { notFound } from "next/navigation";
import { EyeIcon } from "lucide-react";

import { FlowTopBar } from "@/components/flow-top-bar";
import { MarkAsPaidButton } from "@/components/payments/mark-as-paid-button";
import { RentStatusBadge } from "@/components/tenants/tenant-row";
import { formatInitials, formatLongDate, formatPeriodRange, formatRupees, formatShortDate, formatTime } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getWorkspaceContext } from "@/lib/workspace";

export default async function PaymentDetailPage({ params }: PageProps<"/payments/[rentDueId]">) {
  const { rentDueId } = await params;
  const supabase = await createSupabaseServerClient();

  const { data: rentDue } = await supabase
    .from("rent_dues")
    .select("id, tenant_id, amount_minor, due_date, period_start, period_end, status")
    .eq("id", rentDueId)
    .maybeSingle();
  if (!rentDue) {
    notFound();
  }

  const context = await getWorkspaceContext();
  const [tenantResult, submissionResult, labelResult, confirmationResult] = await Promise.all([
    supabase.from("tenants").select("id, full_name").eq("id", rentDue.tenant_id).single(),
    supabase
      .from("payment_submissions")
      .select("status, review_reason, created_at")
      .eq("rent_due_id", rentDueId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("rent_dues_v").select("display_label").eq("id", rentDueId).maybeSingle(),
    supabase.from("payment_confirmations").select("confirmed_at, confirmed_by, method").eq("rent_due_id", rentDueId).maybeSingle(),
  ]);

  const tenantName = tenantResult.data?.full_name ?? "";
  const submission = submissionResult.data;
  const label = labelResult.data?.display_label ?? null;
  const confirmation = confirmationResult.data;
  let confirmedLine = "";
  if (confirmation) {
    const confirmer = confirmation.method === "screenshot_auto" ? "Screenshot check" : confirmation.confirmed_by === context?.user.id ? "You" : "Owner";
    const isToday = formatShortDate(confirmation.confirmed_at) === formatShortDate(new Date());
    confirmedLine = `${confirmer}, ${isToday ? "today" : formatShortDate(confirmation.confirmed_at)} ${formatTime(confirmation.confirmed_at)}`;
  }
  const sentAt = submission
    ? `Screenshot sent ${formatShortDate(submission.created_at)}, ${formatTime(submission.created_at)}`
    : "No screenshot yet";

  return (
    <>
      <FlowTopBar title="Payment" backHref="/payments">
        <div className="pr-2">
          <RentStatusBadge label={label} />
        </div>
      </FlowTopBar>
      <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4 md:p-6">
        {submission?.status === "failed" ? (
          <div className="flex gap-3 rounded-xl bg-status-not-verified-soft p-3 text-status-not-verified">
            <EyeIcon className="mt-px size-[22px] shrink-0" strokeWidth={1.75} />
            <p className="text-[13px] leading-[18px]">{submission.review_reason || "No reason recorded."}</p>
          </div>
        ) : null}

        <Link
          href={`/tenants/${rentDue.tenant_id}`}
          className="flex items-center gap-3.5 rounded-2xl border bg-card p-4 outline-none hover-row"
        >
          <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent text-lg font-bold text-accent-foreground">
            {formatInitials(tenantName)}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[17px] leading-6 font-semibold">{tenantName}</h2>
            <p className="text-[13px] leading-[18px] text-muted-foreground">{sentAt}</p>
          </div>
        </Link>

        <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
          <div>
            <p className="text-[13px] leading-[18px] text-muted-foreground">Rent due</p>
            <p className="text-[28px] leading-[34px] font-bold tabular-nums">{formatRupees(rentDue.amount_minor)}</p>
          </div>
          <div className="divide-y">
            <div className="flex justify-between gap-3 py-2.5">
              <span className="text-[13px] text-muted-foreground">Due date</span>
              <span className="text-sm font-semibold tabular-nums">{formatLongDate(rentDue.due_date)}</span>
            </div>
            <div className="flex justify-between gap-3 py-2.5">
              <span className="text-[13px] text-muted-foreground">Rental period</span>
              <span className="text-right text-sm font-semibold tabular-nums">
                {formatPeriodRange(rentDue.period_start, rentDue.period_end)}
              </span>
            </div>
            {confirmedLine ? (
              <div className="flex justify-between gap-3 py-2.5">
                <span className="text-[13px] text-muted-foreground">Confirmed by</span>
                <span className="text-sm font-semibold tabular-nums">{confirmedLine}</span>
              </div>
            ) : null}
          </div>
        </section>

        {rentDue.status !== "paid" ? (
          <MarkAsPaidButton rentDueId={rentDueId} tenantId={rentDue.tenant_id} tenantName={tenantName} amountText={formatRupees(rentDue.amount_minor)} dueDateText={formatShortDate(rentDue.due_date)} />
        ) : null}
      </main>
    </>
  );
}
