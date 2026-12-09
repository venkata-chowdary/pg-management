import { cn } from "@/lib/utils";

export function PhoneFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("w-full max-w-[160px] rounded-[26px] bg-foreground p-1.5 shadow-overlay sm:max-w-[240px] sm:rounded-[34px] sm:p-2", className)}>
      <div className="aspect-[390/844] overflow-hidden rounded-[20px] bg-card sm:rounded-[26px]">{children}</div>
    </div>
  );
}
