"use client";

import { useState, useTransition } from "react";
import { AlertTriangleIcon, CheckIcon } from "lucide-react";
import { toast } from "sonner";

import { markRentDuePaidAction } from "@/app/payment-actions";
import { ResponsiveOverlay } from "@/components/tenants/responsive-overlay";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function MarkAsPaidButton({
  rentDueId,
  tenantId,
  tenantName,
  amountText,
  dueDateText,
  compact,
}: {
  rentDueId: string;
  tenantId: string;
  tenantName: string;
  amountText: string;
  dueDateText?: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function confirmPaid() {
    if (pending) {
      return;
    }
    setError("");
    startTransition(async () => {
      const result = await markRentDuePaidAction(rentDueId, tenantId);
      if (result.done) {
        toast.success("Marked Paid");
        setOpen(false);
        return;
      }
      setError(result.error);
    });
  }

  return (
    <>
      {compact ? (
        <Button variant="soft" size="row" className="shrink-0" onClick={() => setOpen(true)}>
          <CheckIcon className="size-4" strokeWidth={2.25} />
          Mark as Paid
        </Button>
      ) : (
        <Button size="lg" className="w-full" onClick={() => setOpen(true)}>
          Mark as Paid
        </Button>
      )}
      <ResponsiveOverlay open={open} onOpenChange={(next) => (pending ? undefined : setOpen(next))} title={`Mark ${amountText} from ${tenantName} as Paid?`}>
        <div className="flex flex-col gap-3.5">
          {error ? (
            <Alert variant="destructive">
              <AlertTriangleIcon />
              <AlertTitle className="font-semibold">{error}</AlertTitle>
            </Alert>
          ) : null}
          <p className="text-[15px] leading-[22px] text-muted-foreground">
            {dueDateText ? `Due ${dueDateText}. ` : ""}Use this when the screenshot could not be verified.
          </p>
          <Button size="lg" loading={pending} onClick={confirmPaid}>
            {pending ? "Saving" : error ? "Try again" : "Yes, I received it"}
          </Button>
          <Button type="button" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>
            Go back
          </Button>
        </div>
      </ResponsiveOverlay>
    </>
  );
}
