import Link from "next/link";
import { UserMinusIcon, UserPlusIcon } from "lucide-react";

type TenantName = { id: string; full_name: string };

export function TenantMovement({
  activeCount,
  limit,
  monthName,
  joinedCount,
  joinedNames,
  movedOutCount,
  movedOutNames,
}: {
  activeCount: number;
  limit: number | null;
  monthName: string;
  joinedCount: number;
  joinedNames: TenantName[];
  movedOutCount: number;
  movedOutNames: TenantName[];
}) {
  const usedPercent = limit ? Math.min(Math.round((activeCount / limit) * 100), 100) : 0;
  const movements = [
    { label: "Joined", count: joinedCount, names: joinedNames, Icon: UserPlusIcon, tone: "text-status-paid", soft: "bg-status-paid-soft" },
    { label: "Moved out", count: movedOutCount, names: movedOutNames, Icon: UserMinusIcon, tone: "text-status-due", soft: "bg-muted" },
  ];

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] leading-[22px] font-semibold">Tenants</h3>
        <Link href="/tenants" className="text-[13px] leading-[18px] font-semibold text-primary">
          See all
        </Link>
      </div>

      <div className="flex flex-col gap-2">
        <p className="flex items-baseline gap-2 tabular-nums">
          <span className="text-[28px] leading-9 font-bold">{activeCount}</span>
          <span className="text-[13px] leading-[18px] text-muted-foreground">active{limit ? ` of ${limit} on your plan` : ""}</span>
        </p>
        {limit ? (
          <div role="img" aria-label={`${usedPercent}% of the plan limit used`} className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${usedPercent}%` }} />
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {movements.map((movement) => (
          <div key={movement.label} className="flex flex-col gap-2 rounded-xl border p-3">
            <div className="flex items-center gap-2">
              <span className={`flex size-8 shrink-0 items-center justify-center rounded-full ${movement.soft} ${movement.tone}`}>
                <movement.Icon className="size-4" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <p className="text-[22px] leading-7 font-bold tabular-nums">{movement.count}</p>
              </div>
            </div>
            <p className="text-[13px] leading-[18px] font-semibold">
              {movement.label} in {monthName}
            </p>
            {movement.names.length > 0 ? (
              <ul className="flex flex-col text-[13px] leading-[18px]">
                {movement.names.map((tenant) => (
                  <li key={tenant.id} className="truncate">
                    <Link href={`/tenants/${tenant.id}`} className="text-muted-foreground hover:text-foreground">
                      {tenant.full_name}
                    </Link>
                  </li>
                ))}
                {movement.count > movement.names.length ? (
                  <li className="text-muted-foreground">+{movement.count - movement.names.length} more</li>
                ) : null}
              </ul>
            ) : (
              <p className="text-[13px] leading-[18px] text-muted-foreground">Nobody</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
