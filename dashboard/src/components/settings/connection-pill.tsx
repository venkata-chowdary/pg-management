import { CheckIcon, PhoneOffIcon } from "lucide-react";

export function ConnectionPill({ status }: { status: string }) {
  if (status === "active") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-status-paid-soft px-2.5 py-1 text-[13px] leading-[18px] font-semibold text-status-paid">
        <CheckIcon className="size-3.5" strokeWidth={2.5} />
        Working
      </span>
    );
  }
  if (status === "paused" || status === "disconnected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-status-overdue-soft px-2.5 py-1 text-[13px] leading-[18px] font-semibold text-status-overdue">
        <PhoneOffIcon className="size-3.5" strokeWidth={2.5} />
        Paused
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-[13px] leading-[18px] font-semibold text-muted-foreground">
      Not set up
    </span>
  );
}
