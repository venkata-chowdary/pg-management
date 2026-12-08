import { cache } from "react";

import { createSupabaseServerClient } from "@/lib/supabase-server";

export const getWorkspaceContext = cache(async () => {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }

  const { data: membership } = await supabase
    .from("memberships")
    .select("workspaces(id, name)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return {
    user,
    workspace: membership?.workspaces ?? null,
  };
});
