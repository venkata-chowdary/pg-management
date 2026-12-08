import Link from "next/link";
import { ChevronRightIcon, PhoneIcon } from "lucide-react";

import { signOutAction } from "@/app/(auth)/actions";
import { ConnectionPill } from "@/components/settings/connection-pill";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getSettingsOverview } from "@/lib/settings";
import { describeLastCheck, formatClock, summariseOffsets } from "@/lib/settings-format";

function SectionTitle({ children }: { children: string }) {
  return <p className="px-1 pt-4 pb-1.5 text-[13px] leading-[18px] font-semibold text-muted-foreground">{children}</p>;
}

function SettingsRow({ href, label, value }: { href?: string; label: string; value?: string }) {
  const content = (
    <>
      <span className="min-w-0 flex-1 text-[15px] leading-[22px] font-medium">{label}</span>
      {value ? <span className="text-right text-[13px] leading-[18px] text-muted-foreground">{value}</span> : null}
      {href ? <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" /> : null}
    </>
  );
  const className = "flex min-h-14 items-center gap-3 px-4";
  return href ? (
    <Link href={href} className={`${className} outline-none hover:bg-accent focus-visible:bg-accent`}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

export default async function SettingsPage() {
  const overview = await getSettingsOverview();

  if (!overview) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
        <p className="text-[17px] leading-6 font-semibold">Could not load settings</p>
        <Button variant="outline" size="lg" render={<Link href="/settings" />} nativeButton={false}>
          Try again
        </Button>
      </div>
    );
  }

  const limit = overview.active_tenant_limit;
  const atLimit = limit !== null && overview.active_tenant_count >= limit;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col">
      <h2 className="text-[22px] leading-7 font-bold">Settings</h2>

      <SectionTitle>Connection</SectionTitle>
      <Card className="divide-y p-0">
        <Link
          href="/settings/whatsapp"
          className="flex min-h-[72px] items-center gap-3 px-4 outline-none hover:bg-accent focus-visible:bg-accent"
        >
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
            <PhoneIcon className="size-5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] leading-[22px] font-semibold">WhatsApp</p>
            <p className="text-[13px] leading-[18px] text-muted-foreground">{describeLastCheck(overview.last_health_check_at)}</p>
          </div>
          <ConnectionPill status={overview.connection_status} />
          <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" />
        </Link>
      </Card>

      <SectionTitle>Reminders</SectionTitle>
      <Card className="divide-y p-0">
        <SettingsRow href="/settings/reminders" label="Reminder days" value={summariseOffsets(overview.reminder_offsets)} />
        <SettingsRow
          href="/settings/reminders"
          label="Sending hours"
          value={`${formatClock(overview.send_window_start)} to ${formatClock(overview.send_window_end)}`}
        />
        <SettingsRow
          href="/settings/reminders"
          label="Grace period"
          value={`${overview.grace_days} ${overview.grace_days === 1 ? "day" : "days"}`}
        />
      </Card>

      <SectionTitle>Messages</SectionTitle>
      <Card className="p-0">
        <SettingsRow href="/settings/messages" label="Message texts" />
      </Card>

      <SectionTitle>Plan</SectionTitle>
      <Card className="gap-2.5 p-4">
        <div className="flex items-baseline justify-between">
          <p className="text-[15px] leading-[22px] font-semibold">{overview.plan_name ?? "No plan yet"}</p>
          {limit !== null ? (
            <p className="text-[13px] leading-[18px] text-muted-foreground">
              <span className="font-semibold text-foreground tabular-nums">
                {overview.active_tenant_count} of {limit}
              </span>{" "}
              tenants
            </p>
          ) : null}
        </div>
        {limit !== null ? (
          <Progress
            value={Math.min(100, (overview.active_tenant_count / limit) * 100)}
            aria-label="Tenants used"
            className={atLimit ? "[&_[data-slot=progress-indicator]]:bg-status-overdue" : undefined}
          />
        ) : null}
        {atLimit ? (
          <p className="text-[13px] leading-[18px] text-status-overdue">Mark a moved-out tenant inactive to add more.</p>
        ) : null}
      </Card>

      <SectionTitle>Account</SectionTitle>
      <Card className="p-0">
        <SettingsRow label="Email" value={overview.owner_email} />
      </Card>
      <form action={signOutAction} className="mt-3">
        <Button type="submit" variant="outline" size="lg" className="w-full">
          Sign out
        </Button>
      </form>
    </div>
  );
}
