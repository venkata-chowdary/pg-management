"use client";

import { useActionState, useState } from "react";
import { AlertTriangleIcon, ChevronDownIcon, PencilIcon } from "lucide-react";
import { toast } from "sonner";

import { changeRentAction } from "@/app/tenant-actions";
import { ResponsiveOverlay } from "@/components/tenants/responsive-overlay";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatLongDate, formatRupeeInput } from "@/lib/format";

const labelClass = "text-xs font-semibold tracking-wide text-muted-foreground";

export function ChangeRentButton({
  tenantId,
  tenantName,
  currentRentRupees,
  effectiveOptions,
}: {
  tenantId: string;
  tenantName: string;
  currentRentRupees: number;
  effectiveOptions: string[];
}) {
  const [open, setOpen] = useState(false);
  const [rentDigits, setRentDigits] = useState(String(currentRentRupees));
  const [state, formAction, pending] = useActionState(
    async (previousState: unknown, formData: FormData) => {
      const result = await changeRentAction(previousState, formData);
      if (result.done) {
        toast.success("Rent updated");
        setOpen(false);
      }
      return result;
    },
    { done: false, fieldErrors: {} as Record<string, string>, error: "" }
  );

  return (
    <>
      <Button variant="outline" className="h-11" onClick={() => setOpen(true)}>
        <PencilIcon />
        Change rent
      </Button>
      <ResponsiveOverlay open={open} onOpenChange={setOpen} title={`Change rent for ${tenantName}`}>
        <form action={formAction} className="flex flex-col gap-3.5">
          <input type="hidden" name="tenant_id" value={tenantId} />
          {state.error ? (
            <Alert variant="destructive">
              <AlertTriangleIcon />
              <AlertTitle className="font-semibold">{state.error}</AlertTitle>
            </Alert>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="change_monthly_rent" className={labelClass}>
              NEW MONTHLY RENT
            </Label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[15px] font-medium text-muted-foreground">₹</span>
              <Input
                id="change_monthly_rent"
                name="monthly_rent"
                inputMode="numeric"
                autoComplete="off"
                value={formatRupeeInput(rentDigits)}
                onChange={(event) => setRentDigits(event.target.value.replace(/\D/g, "").slice(0, 7))}
                className="pl-8 tabular-nums"
                aria-invalid={Boolean(state.fieldErrors.monthly_rent)}
              />
            </div>
            {state.fieldErrors.monthly_rent ? <p className="text-[13px] leading-[18px] text-destructive">{state.fieldErrors.monthly_rent}</p> : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="effective_from" className={labelClass}>
              EFFECTIVE FROM
            </Label>
            <div className="relative">
              <select
                id="effective_from"
                name="effective_from"
                className="h-12 w-full appearance-none rounded-lg border-[1.5px] border-input bg-card px-3.5 pr-11 text-[15px] font-medium tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-accent"
              >
                {effectiveOptions.map((dueDate, index) => (
                  <option key={dueDate} value={dueDate}>
                    {index === 0 ? `Next rent due, ${formatLongDate(dueDate)}` : formatLongDate(dueDate)}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3.5 size-[22px] -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
            </div>
            {state.fieldErrors.effective_from ? <p className="text-[13px] leading-[18px] text-destructive">{state.fieldErrors.effective_from}</p> : null}
          </div>
          <div className="flex gap-3 rounded-xl bg-warning-soft p-3 text-warning">
            <AlertTriangleIcon className="mt-px size-[22px] shrink-0" strokeWidth={1.75} />
            <p className="text-[13px] leading-[18px]">Past rent dues keep their old amount.</p>
          </div>
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? "Saving" : "Save new rent"}
          </Button>
          <Button type="button" variant="ghost" className="h-11" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </form>
      </ResponsiveOverlay>
    </>
  );
}
