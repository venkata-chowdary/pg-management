import { cache } from "react";

import { createSupabaseServerClient } from "@/lib/supabase-server";

export const getSettingsOverview = cache(async () => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("settings_overview");
  if (error || !data?.[0]) {
    return null;
  }
  return data[0];
});
