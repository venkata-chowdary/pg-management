import Link from "next/link";
import { BellIcon, BadgeCheckIcon, UserPlusIcon, WalletIcon } from "lucide-react";

export function QuickActions() {
  const actions = [
    { label: "Add Tenant", href: "/tenants/new", Icon: UserPlusIcon },
    { label: "Collect Rent", href: "/tenants?filter=overdue", Icon: WalletIcon },
    { label: "Send Rent Reminder", href: "/settings/reminders", Icon: BellIcon },
    { label: "Verify Payment", href: "/payments", Icon: BadgeCheckIcon },
  ];

  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex min-h-11 items-center text-[17px] leading-6 font-semibold">Quick actions</h3>
      <div className="grid grid-cols-2 gap-3 min-[1120px]:grid-cols-4">
        {actions.map((action) => (
          <Link
            key={action.label}
            href={action.href}
            className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl border bg-card p-3 text-center text-[13px] leading-[18px] font-semibold outline-none hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-accent"
          >
            <action.Icon className="size-5 text-primary" strokeWidth={2} />
            {action.label}
          </Link>
        ))}
      </div>
    </section>
  );
}
