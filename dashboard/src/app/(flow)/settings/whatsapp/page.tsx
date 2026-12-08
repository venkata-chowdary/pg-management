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
  const disconnected = overview?.connection_status === "disconnected";

  return (
    <>
      <FlowTopBar title="WhatsApp connection" backHref="/settings" />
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
                    {disconnected ? "Reminders stopped" : describeLastCheck(overview.last_health_check_at)}
                  </p>
                </div>
                <ConnectionPill status={overview.connection_status} />
              </div>
            </Card>
            {disconnected ? (
              <Card className="gap-3 p-4">
                <p className="text-[15px] leading-[22px] font-semibold">To reconnect</p>
                <ol className="flex list-decimal flex-col gap-2 pl-5 text-[15px] leading-[22px]">
                  <li>Open your Wapio dashboard</li>
                  <li>Reconnect the PG&apos;s WhatsApp number there</li>
                  <li>Come back here. The red banner goes away after the next check</li>
                </ol>
              </Card>
            ) : null}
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
