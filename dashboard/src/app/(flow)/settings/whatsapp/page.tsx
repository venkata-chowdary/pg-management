import Link from "next/link";
import { PhoneIcon } from "lucide-react";

import { FlowTopBar } from "@/components/flow-top-bar";
import { ConnectionPill } from "@/components/settings/connection-pill";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getSettingsOverview } from "@/lib/settings";
import { describeLastCheck } from "@/lib/settings-format";

export default async function WhatsappConnectionPage() {
  const overview = await getSettingsOverview();
  const paused = overview?.sender_status === "paused" || overview?.sender_status === "disconnected";
  const phone = overview?.sender_phone;

  return (
    <>
      <FlowTopBar title="WhatsApp messages" backHref="/settings" />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 p-4 md:p-6">
        {overview ? (
          <>
            <Card className="gap-1 p-4">
              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                  <PhoneIcon className="size-5" strokeWidth={1.75} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] leading-[22px] font-semibold">WhatsApp</p>
                  <p className="text-[13px] leading-[18px] text-muted-foreground">
                    {paused ? "Messaging is paused" : describeLastCheck(overview.last_health_check_at)}
                  </p>
                </div>
                <ConnectionPill status={overview.sender_status} />
              </div>
            </Card>
            {paused ? (
              <Card className="gap-2 p-4">
                <p className="text-[15px] leading-[22px] font-semibold">We are fixing it</p>
                <p className="text-[15px] leading-[22px]">
                  Reminders and replies are on hold. Nothing is lost. They go out once messaging is back, and you do not need to do anything.
                </p>
              </Card>
            ) : null}
            <Card className="gap-2 p-4">
              <p className="text-[15px] leading-[22px] font-semibold">How tenants see your messages</p>
              <p className="text-[15px] leading-[22px]">
                Reminders go out from the Vency number{phone ? ` (+${phone})` : ""} with your PG name at the top and your signature at the end. Ask your tenants to save the number so they
                recognise it.
              </p>
            </Card>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="text-[17px] leading-6 font-semibold">Could not load the connection</p>
            <Button variant="outline" size="lg" render={<Link href="/settings/whatsapp" />} nativeButton={false}>
              Try again
            </Button>
          </div>
        )}
      </main>
    </>
  );
}
