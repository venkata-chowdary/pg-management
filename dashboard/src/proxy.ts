import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { Database } from "@/lib/database.types";

const signedOutPaths = ["/login", "/forgot-password", "/auth/confirm", "/about", "/privacy", "/terms", "/robots.txt", "/manifest.webmanifest", "/icons", "/apple-icon.png", "/landing"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims ?? null;

  const path = request.nextUrl.pathname;
  const isSignedOutPath = path === "/" || signedOutPaths.some((signedOutPath) => path === signedOutPath || path.startsWith(`${signedOutPath}/`));

  let redirectPath = null;
  if (!user && !isSignedOutPath) {
    redirectPath = "/login";
  }
  if (user && (path === "/" || path === "/login" || path === "/forgot-password")) {
    redirectPath = "/overview";
  }

  if (redirectPath) {
    const redirectResponse = NextResponse.redirect(new URL(redirectPath, request.url));
    response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
    return redirectResponse;
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
