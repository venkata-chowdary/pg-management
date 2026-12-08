"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { AlertTriangleIcon } from "lucide-react";

import { createTenantAction, updateTenantAction } from "@/app/tenant-actions";
import { DateField } from "@/components/tenants/date-field";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addDaysToIso, formatOrdinal, formatPhoneInput, formatRupeeInput, formatShortDate } from "@/lib/format";
import { describeRentSchedule } from "@/lib/rent-dates";

const labelClass = "text-xs font-semibold tracking-wide text-muted-foreground";

export function TenantForm({
  mode,
  tenantId,
  initial,
  activeCount,
  tenantLimit,
}: {
  mode: "create" | "edit";
  tenantId?: string;
  initial: { fullName: string; phoneDigits: string; rentRupees: string; moveInDate: string; note: string };
  activeCount: number;
  tenantLimit: number | null;
}) {
  const [state, formAction, pending] = useActionState(mode === "create" ? createTenantAction : updateTenantAction, {
    fieldErrors: {} as Record<string, string>,
    error: "",
    values: initial,
  });
  const [fullName, setFullName] = useState(initial.fullName);
  const [phoneDigits, setPhoneDigits] = useState(initial.phoneDigits);
  const [rentDigits, setRentDigits] = useState(initial.rentRupees);
  const [moveInDate, setMoveInDate] = useState(initial.moveInDate);
  const [note, setNote] = useState(initial.note);

  const schedule = moveInDate ? describeRentSchedule(moveInDate) : null;

  return (
    <form action={formAction} className="flex flex-1 flex-col gap-4">
      {mode === "edit" ? <input type="hidden" name="tenant_id" value={tenantId} /> : null}
      {state.error ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle className="font-semibold">{state.error}</AlertTitle>
        </Alert>
      ) : null}

      <h2 className="text-[17px] leading-6 font-semibold">Tenant</h2>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="full_name" className={labelClass}>
          FULL NAME
        </Label>
        <Input
          id="full_name"
          name="full_name"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          autoComplete="off"
          aria-invalid={Boolean(state.fieldErrors.full_name)}
          aria-describedby={state.fieldErrors.full_name ? "full_name-error" : undefined}
        />
        {state.fieldErrors.full_name ? (
          <p id="full_name-error" className="text-[13px] leading-[18px] text-destructive">
            {state.fieldErrors.full_name}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="phone" className={labelClass}>
          WHATSAPP NUMBER
        </Label>
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[15px] font-medium text-muted-foreground">+91</span>
          <Input
            id="phone"
            name="phone"
            inputMode="numeric"
            autoComplete="off"
            value={formatPhoneInput(phoneDigits)}
            onChange={(event) => setPhoneDigits(event.target.value.replace(/\D/g, "").slice(0, 10))}
            className="pl-12 tabular-nums"
            aria-invalid={Boolean(state.fieldErrors.phone)}
            aria-describedby={state.fieldErrors.phone ? "phone-error" : undefined}
          />
        </div>
        {state.fieldErrors.phone ? (
          <p id="phone-error" className="text-[13px] leading-[18px] text-destructive">
            {state.fieldErrors.phone}
          </p>
        ) : null}
      </div>

      {mode === "create" ? (
        <>
          <h2 className="mt-1 text-[17px] leading-6 font-semibold">Rent</h2>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="monthly_rent" className={labelClass}>
              MONTHLY RENT
            </Label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[15px] font-medium text-muted-foreground">₹</span>
              <Input
                id="monthly_rent"
                name="monthly_rent"
                inputMode="numeric"
                autoComplete="off"
                value={formatRupeeInput(rentDigits)}
                onChange={(event) => setRentDigits(event.target.value.replace(/\D/g, "").slice(0, 7))}
                className="pl-8 tabular-nums"
                aria-invalid={Boolean(state.fieldErrors.monthly_rent)}
                aria-describedby={state.fieldErrors.monthly_rent ? "monthly_rent-error" : undefined}
              />
            </div>
            {state.fieldErrors.monthly_rent ? (
              <p id="monthly_rent-error" className="text-[13px] leading-[18px] text-destructive">
                {state.fieldErrors.monthly_rent}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="move_in_date" className={labelClass}>
              MOVE-IN DATE
            </Label>
            <DateField
              id="move_in_date"
              name="move_in_date"
              value={moveInDate}
              onChange={setMoveInDate}
              invalid={Boolean(state.fieldErrors.move_in_date)}
              describedBy={state.fieldErrors.move_in_date ? "move_in_date-error" : undefined}
            />
            {state.fieldErrors.move_in_date ? (
              <p id="move_in_date-error" className="text-[13px] leading-[18px] text-destructive">
                {state.fieldErrors.move_in_date}
              </p>
            ) : null}
          </div>

          {schedule ? (
            <div className="flex flex-col gap-0.5 rounded-2xl bg-accent p-3.5 text-accent-foreground" aria-live="polite">
              <p className="text-sm leading-5 font-semibold">Rent due on the {formatOrdinal(schedule.dueDay)} each month</p>
              <p className="text-[13px] leading-[18px]">
                Next due {formatShortDate(schedule.nextDue)} · period {formatShortDate(schedule.nextDue)} to{" "}
                {formatShortDate(addDaysToIso(schedule.periodEnd, -1))}
              </p>
            </div>
          ) : null}
        </>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="note" className={labelClass}>
          NOTE (OPTIONAL)
        </Label>
        <Input id="note" name="note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add a note" autoComplete="off" />
      </div>

      {mode === "create" && tenantLimit !== null ? (
        <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
          {activeCount + 1} of {tenantLimit} tenants after saving
        </p>
      ) : null}

      <div className="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 border-t bg-card px-4 pt-3 pb-4 md:-mx-6 md:px-6">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving" : mode === "create" ? "Save tenant" : "Save changes"}
        </Button>
        <Button variant="ghost" className="h-11" render={<Link href={tenantId ? `/tenants/${tenantId}` : "/tenants"} />} nativeButton={false}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
