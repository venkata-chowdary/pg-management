"use client";

import { ReactNode } from "react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useTabletUp } from "@/hooks/use-tablet-up";

export function ResponsiveOverlay({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
}) {
  const tabletUp = useTabletUp();

  if (tabletUp) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex flex-col gap-4 p-5 sm:max-w-md">
          <DialogTitle className="pr-8 text-[17px] leading-6 font-semibold">{title}</DialogTitle>
          {children}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" showCloseButton={false} className="gap-3.5 rounded-t-3xl px-4 pt-5 pb-6">
        <div className="h-1 w-10 self-center rounded-full bg-border" />
        <SheetTitle className="text-[17px] leading-6 font-semibold">{title}</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}
