"use client";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";

export function ToastButton() {
  return (
    <Button variant="outline" onClick={() => toast.success("Marked Paid · Ananya Singh")}>
      Show toast
    </Button>
  );
}
