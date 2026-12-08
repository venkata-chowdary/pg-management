"use client";

import { useActionState, useState } from "react";
import { AlertTriangleIcon } from "lucide-react";
import { toast } from "sonner";

import { deactivateTenantAction } from "@/app/tenant-actions";
import { DateField } from "@/components/tenants/date-field";
import { ResponsiveOverlay } from "@/components/tenants/responsive-overlay";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export function MarkInactiveButton({
  tenantId,
  tenantName,
  today,
  moveInDate,
}: {
  tenantId: string;
  tenantName: string;
  today: string;
  moveInDate: string;
}) {
  const [open, setOpen] = useState(false);
  const [moveOutDate, setMoveOutDate] = useState(today);
  const [state, formAction, pending] = useActionState(
    async (previousState: unknown, formData: FormData) => {
      const result = await deactivateTenantAction(previousState, formData);
      if (result.done) {
        toast.success("Marked inactive");
        setOpen(false);
      }
      return result;
    },
    { done: false, fieldErrors: {} as Record<string, string>, error: "" }
  );

  return (
    <>
      <Button variant="destructive" size="lg" className="w-full" onClick={() => setOpen(true)}>
        Mark inactive
      </Button>
      <ResponsiveOverlay open={open} onOpenChange={setOpen} title={`Mark ${tenantName} inactive?`}>
        <form action={formAction} className="flex flex-col gap-3.5">
          <input type="hidden" name="tenant_id" value={tenantId} />
          {state.error ? (
            <Alert variant="destructive">
              <AlertTriangleIcon />
              <AlertTitle className="font-semibold">{state.error}</AlertTitle>
            </Alert>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="move_out_date" className="text-xs font-semibold tracking-wide text-muted-foreground">
              MOVE-OUT DATE
            </Label>
            <DateField
              id="move_out_date"
              name="move_out_date"
              value={moveOutDate}
              onChange={setMoveOutDate}
              earliestDate={moveInDate}
              invalid={Boolean(state.fieldErrors.move_out_date)}
            />
            {state.fieldErrors.move_out_date ? <p className="text-[13px] leading-[18px] text-destructive">{state.fieldErrors.move_out_date}</p> : null}
          </div>
          <p className="text-[15px] leading-[22px] text-muted-foreground">Reminders and future rent stop. History stays.</p>
          <Button type="submit" size="lg" className="bg-destructive text-primary-foreground hover:bg-destructive/90" disabled={pending}>
            {pending ? "Saving" : "Mark inactive"}
          </Button>
          <Button type="button" variant="ghost" className="h-11" onClick={() => setOpen(false)}>
            Go back
          </Button>
        </form>
      </ResponsiveOverlay>
    </>
  );
}
