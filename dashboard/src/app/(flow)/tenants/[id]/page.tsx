import { notFound } from "next/navigation";
import Link from "next/link";
import { AlertTriangleIcon, EyeIcon, PencilIcon } from "lucide-react";

import { FlowTopBar } from "@/components/flow-top-bar";
import { ChangeRentButton } from "@/components/tenants/change-rent-button";
import { MarkInactiveButton } from "@/components/tenants/mark-inactive-button";
import { MarkAsPaidButton } from "@/components/payments/mark-as-paid-button";
import { ReminderSwitch } from "@/components/tenants/reminder-switch";
import { RentStatusBadge } from "@/components/tenants/tenant-row";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { addDaysToIso, formatInitials, formatLongDate, formatPeriodRange, formatPhone, formatRupees, formatRupeesOrDash, formatShortDate, getTodayIso, minorToRupees } from "@/lib/format";
import { dueDatesAfter } from "@/lib/rent-dates";
import { createSupabaseServerClient } from "@/lib/supabase-server";

const activityLabels: Record<string, string> = {
  tenant_created: "Tenant added",
  tenant_updated: "Details updated",
  reminders_paused: "Reminders paused",
  reminders_resumed: "Reminders resumed",
  tenant_deactivated: "Marked inactive",
  rent_marked_paid: "Marked Paid by you",
};

export default async function TenantDetailPage({ params }: PageProps<"/tenants/[id]">) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();

  const [tenantResult, termsResult, duesResult, activityResult] = await Promise.all([
    supabase.from("tenant_list_v").select("tenant_id, workspace_id, active, current_rent_minor, display_label, due_date, due_day, full_name, move_in_date, move_out_date, overdue_days, period_end, period_start, phone, reminders_paused, rent_due_amount_minor, rent_due_id, rent_due_status").eq("tenant_id", id).maybeSingle(),
    supabase.from("tenant_rent_terms").select("id, amount_minor, effective_from").eq("tenant_id", id).order("effective_from", { ascending: false }),
    supabase.from("rent_dues_v").select("id, due_date, amount_minor, display_label, overdue_days").eq("tenant_id", id).order("due_date", { ascending: false }).limit(12),
    supabase.from("audit_events").select("id, action, details, created_at").eq("entity_type", "tenant").eq("entity_id", id).order("created_at", { ascending: false }).limit(10),
  ]);

  const tenant = tenantResult.data;
  if (!tenant || !tenant.workspace_id) {
    notFound();
  }

  const terms = termsResult.data ?? [];
  const dues = duesResult.data ?? [];
  const activity = activityResult.data ?? [];

  const [workspaceResult, reasonResult, reminderResult] = await Promise.all([
    supabase.from("workspaces").select("grace_days, reminder_offsets, send_window_start, send_window_end").eq("id", tenant.workspace_id).single(),
    tenant.rent_due_id
      ? supabase.from("payment_submissions").select("review_reason").eq("rent_due_id", tenant.rent_due_id).eq("status", "failed").order("created_at", { ascending: false }).limit(1).maybeSingle()
      : null,
    tenant.rent_due_id ? supabase.from("reminder_events").select("slot_key").eq("rent_due_id", tenant.rent_due_id).eq("status", "sent") : null,
  ]);

  const workspace = workspaceResult.data;
  if (!workspace) {
    notFound();
  }

  const today = getTodayIso();
  const currentTerm = terms.find((term) => term.effective_from <= today) ?? terms[terms.length - 1];
  const scheduledTerm = [...terms].reverse().find((term) => term.effective_from > today);

  const hasRentDue = tenant.rent_due_id !== null;
  const unpaid = hasRentDue && tenant.rent_due_status !== "paid";
  const daysLate = tenant.active && tenant.overdue_days !== null && Number(tenant.overdue_days) > 0 ? Number(tenant.overdue_days) : 0;

  const failureReason = reasonResult?.data?.review_reason ?? "";
  const sentSlots = (reminderResult?.data ?? []).map((event) => event.slot_key);

  let nextReminderText = "";
  if (tenant.active && !tenant.reminders_paused && unpaid && tenant.due_date && tenant.move_in_date && tenant.due_date > tenant.move_in_date) {
    const timeNow = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour12: false }).slice(0, 8);
    const nextOffset = [...workspace.reminder_offsets]
      .sort((first, second) => first - second)
      .find((offset) => {
        const reminderDate = addDaysToIso(tenant.due_date!, offset);
        if (sentSlots.includes(`d${offset}`) || reminderDate < today) return false;
        return reminderDate > today || timeNow < workspace.send_window_end;
      });
    if (nextOffset !== undefined) {
      const reminderDate = addDaysToIso(tenant.due_date, nextOffset);
      const [startHour, startMinute] = workspace.send_window_start.split(":").map(Number);
      const clock = `${startHour % 12 || 12}:${String(startMinute).padStart(2, "0")} ${startHour < 12 ? "am" : "pm"}`;
      nextReminderText = `Next: ${reminderDate === today ? "today" : formatShortDate(reminderDate)}, ${clock}`;
    }
  }

  const latestDueDate = dues[0]?.due_date ?? "";
  const afterDate = [latestDueDate, addDaysToIso(today, -1), tenant.move_in_date ?? ""].sort().pop()!;
  const takenDates = terms.map((term) => term.effective_from);
  const effectiveOptions = dueDatesAfter(Number(tenant.due_day), afterDate, 4)
    .filter((dueDate) => !takenDates.includes(dueDate))
    .slice(0, 3);

  const fullName = tenant.full_name ?? "";

  return (
    <>
      <FlowTopBar title="Tenant" backHref="/tenants">
        {tenant.active ? (
          <Link href={`/tenants/${id}/edit`} className={`${buttonVariants({ variant: "ghost" })} gap-1.5 px-3`}>
            <PencilIcon className="size-[18px]" strokeWidth={1.75} />
            Edit
          </Link>
        ) : null}
      </FlowTopBar>
      <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4 md:p-6">
        <section className="flex items-center gap-3.5 rounded-2xl border bg-card p-4">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent text-lg font-bold text-accent-foreground">
            {formatInitials(fullName)}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[17px] leading-6 font-semibold">{fullName}</h2>
            <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
              {tenant.active ? formatPhone(tenant.phone ?? "") : `Moved out ${tenant.move_out_date ? formatShortDate(tenant.move_out_date) : "date not recorded"}`}
            </p>
          </div>
          {tenant.active ? null : <Badge variant="inactive">Inactive</Badge>}
        </section>

        <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] leading-[18px] text-muted-foreground">Current rent due</p>
              <p className="text-[28px] leading-[34px] font-bold tabular-nums">
                {hasRentDue ? formatRupeesOrDash(tenant.rent_due_amount_minor) : formatRupeesOrDash(tenant.current_rent_minor)}
              </p>
            </div>
            <RentStatusBadge label={tenant.display_label} />
          </div>
          {hasRentDue && tenant.due_date && tenant.period_start && tenant.period_end ? (
            <div className="divide-y">
              {daysLate > 0 ? (
                <p className="flex items-center gap-1 pb-2.5 text-[13px] leading-[18px] font-semibold text-status-overdue">
                  <AlertTriangleIcon className="size-[13px]" strokeWidth={2.25} />
                  {daysLate} {daysLate === 1 ? "day" : "days"} late
                </p>
              ) : null}
              <div className="flex justify-between gap-3 py-2.5">
                <span className="text-[13px] text-muted-foreground">Due date</span>
                <span className="text-sm font-semibold tabular-nums">{formatLongDate(tenant.due_date)}</span>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <span className="text-[13px] text-muted-foreground">Rental period</span>
                <span className="text-right text-sm font-semibold tabular-nums">{formatPeriodRange(tenant.period_start, tenant.period_end)}</span>
              </div>
            </div>
          ) : (
            <p className="text-[13px] leading-[18px] text-muted-foreground">No rent due yet</p>
          )}
          {tenant.active && tenant.rent_due_id && (tenant.rent_due_status === "unpaid" || tenant.rent_due_status === "not_verified") ? (
            <MarkAsPaidButton rentDueId={tenant.rent_due_id} tenantId={id} tenantName={tenant.full_name ?? ""} amountText={formatRupeesOrDash(tenant.rent_due_amount_minor)} />
          ) : null}
          {tenant.display_label === "not_verified" ? (
            <div className="flex gap-3 rounded-xl bg-status-not-verified-soft p-3 text-status-not-verified">
              <EyeIcon className="mt-px size-[22px] shrink-0" strokeWidth={1.75} />
              <p className="text-[13px] leading-[18px]">{failureReason || "No reason recorded."}</p>
            </div>
          ) : null}
        </section>

        {tenant.active ? (
          <section className="rounded-2xl border bg-card p-4">
            <ReminderSwitch tenantId={id} paused={Boolean(tenant.reminders_paused)} nextText={nextReminderText} />
          </section>
        ) : null}

        <section className="flex flex-col gap-1 rounded-2xl border bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[15px] leading-6 font-semibold">Rent</h3>
            {tenant.active && currentTerm ? (
              <ChangeRentButton
                tenantId={id}
                tenantName={fullName}
                currentRentRupees={minorToRupees(currentTerm.amount_minor)}
                effectiveOptions={effectiveOptions}
              />
            ) : null}
          </div>
          {currentTerm ? (
            <div className="divide-y">
              <div className="flex justify-between gap-3 py-2.5">
                <span className="text-[13px] text-muted-foreground">Current rent</span>
                <span className="text-sm font-semibold tabular-nums">{formatRupees(currentTerm.amount_minor)} a month</span>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <span className="text-[13px] text-muted-foreground">Effective from</span>
                <span className="text-sm font-semibold tabular-nums">{formatLongDate(currentTerm.effective_from)}</span>
              </div>
              {scheduledTerm ? (
                <div className="flex justify-between gap-3 py-2.5">
                  <span className="text-[13px] text-muted-foreground">From {formatLongDate(scheduledTerm.effective_from)}</span>
                  <span className="text-sm font-semibold tabular-nums">{formatRupees(scheduledTerm.amount_minor)} a month</span>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[17px] leading-6 font-semibold">Rent history</h3>
          <Link href={`/rent-history?tenant=${id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary outline-none focus-visible:underline">
            See all
          </Link>
        </div>
        {dues.length === 0 ? (
          <p className="rounded-2xl border bg-card p-4 text-[13px] text-muted-foreground">No rent dues yet</p>
        ) : (
          <div className="divide-y overflow-hidden rounded-2xl border bg-card">
            {dues.map((due) => (
              <div key={due.id} className="flex min-h-14 items-center gap-3 px-3.5 py-2.5">
                <p className="min-w-0 flex-1 truncate text-sm font-semibold">Rent due {formatShortDate(due.due_date ?? "")}</p>
                <p className="text-[15px] leading-[22px] font-bold tabular-nums">{formatRupeesOrDash(due.amount_minor)}</p>
                <RentStatusBadge label={due.display_label} />
              </div>
            ))}
          </div>
        )}

        <h3 className="text-[17px] leading-6 font-semibold">Activity</h3>
        <div className="divide-y rounded-2xl border bg-card px-3.5">
          {activity.map((event) => {
            const details = (event.details ?? {}) as { amount_minor?: number };
            const label =
              event.action === "rent_changed" ? `Rent changed to ${formatRupeesOrDash(details.amount_minor)}` : (activityLabels[event.action] ?? event.action);
            return (
              <div key={event.id} className="flex min-h-11 items-center justify-between gap-3 py-2.5">
                <span className="text-sm font-semibold">{label}</span>
                <span className="text-[13px] text-muted-foreground">{formatShortDate(event.created_at) === formatShortDate(new Date()) ? "Today" : formatShortDate(event.created_at)}</span>
              </div>
            );
          })}
        </div>

        {tenant.active ? (
          <MarkInactiveButton tenantId={id} tenantName={fullName} today={today} moveInDate={tenant.move_in_date ?? today} />
        ) : null}
      </main>
    </>
  );
}
