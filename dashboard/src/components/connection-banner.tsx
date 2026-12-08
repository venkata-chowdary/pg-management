import Link from "next/link";
import { PhoneOffIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function ConnectionBanner({ workspaceId }: { workspaceId: string }) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("integrations")
    .select("status")
    .eq("workspace_id", workspaceId)
    .eq("provider", "wapio")
    .order("created_at")
    .limit(1)
    .maybeSingle();

  if (data?.status !== "disconnected") {
    return null;
  }

  return (
    <div role="alert" className="flex items-center gap-3 bg-status-overdue px-4 py-2.5 text-white">
      <PhoneOffIcon className="size-5 shrink-0" strokeWidth={1.75} />
      <p className="min-w-0 flex-1 text-sm leading-5 font-semibold">WhatsApp is disconnected. Reminders stopped.</p>
      <Button variant="secondary" size="sm" render={<Link href="/settings/whatsapp" />} nativeButton={false}>
        Reconnect
      </Button>
    </div>
  );
}
