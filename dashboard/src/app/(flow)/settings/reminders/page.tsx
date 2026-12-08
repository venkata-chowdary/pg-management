import Link from "next/link";

import { FlowTopBar } from "@/components/flow-top-bar";
import { RemindersForm } from "@/components/settings/reminders-form";
import { Button } from "@/components/ui/button";
import { getSettingsOverview } from "@/lib/settings";

export default async function RemindersPage() {
  const overview = await getSettingsOverview();

  return (
    <>
      <FlowTopBar title="Reminders" backHref="/settings" />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col p-4 md:p-6">
        {overview ? (
          <RemindersForm
            initialOffsets={overview.reminder_offsets}
            initialStart={overview.send_window_start}
            initialEnd={overview.send_window_end}
            initialGraceDays={overview.grace_days}
          />
        ) : (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="text-[17px] leading-6 font-semibold">Could not load reminders</p>
            <Button variant="outline" size="lg" render={<Link href="/settings/reminders" />} nativeButton={false}>
              Try again
            </Button>
          </div>
        )}
      </main>
    </>
  );
}
