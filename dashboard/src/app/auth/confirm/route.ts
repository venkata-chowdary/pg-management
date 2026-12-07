import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const otpType = searchParams.get("type") as EmailOtpType | null;
  const requestedNext = searchParams.get("next") ?? "/reset-password";
  const nextPath = requestedNext.startsWith("/") && !requestedNext.startsWith("//") ? requestedNext : "/reset-password";

  const supabase = await createSupabaseServerClient();

  let linkFailed = true;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    linkFailed = Boolean(error);
  } else if (tokenHash && otpType) {
    const { error } = await supabase.auth.verifyOtp({ type: otpType, token_hash: tokenHash });
    linkFailed = Boolean(error);
  }

  if (linkFailed) {
    return NextResponse.redirect(`${origin}/forgot-password?link=expired`);
  }
  return NextResponse.redirect(`${origin}${nextPath}`);
}
