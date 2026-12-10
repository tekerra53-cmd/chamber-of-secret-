import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const nextPath = request.nextUrl.searchParams.get("next") === "/pending"
    ? "/pending"
    : "/dashboard";
  const failurePath = nextPath === "/pending" ? "/register?error=google" : "/login?error=google";

  if (code) {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(nextPath, request.url));
    console.error("Authentication callback failed", error.message);
  }

  return NextResponse.redirect(new URL(failurePath, request.url));
}
