import { PhoneOffIcon } from "lucide-react";

import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function ConnectionBanner() {
  const supabase = await createSupabaseServerClient();
  const { data: messagingDown } = await supabase.rpc("messaging_is_down");

  if (!messagingDown) {
    return null;
  }

  return (
    <div role="alert" className="flex items-center gap-3 bg-status-overdue px-4 py-2.5 text-white">
      <PhoneOffIcon className="size-5 shrink-0" strokeWidth={1.75} />
      <p className="min-w-0 flex-1 text-sm leading-5 font-semibold">Messaging is paused. We are fixing it.</p>
    </div>
  );
}
