import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const destination = request.nextUrl.searchParams.get("next") === "/pending"
    ? "/pending"
    : "/dashboard";
  const callbackUrl = new URL("/auth/callback", request.nextUrl.origin);
  callbackUrl.searchParams.set("next", destination);

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callbackUrl.toString(),
      queryParams: { prompt: "select_account" },
    },
  });

  if (error || !data.url) {
    console.error("Google sign-in could not start", error?.message ?? "No provider URL returned");
    const failurePath = destination === "/pending" ? "/register?error=google" : "/login?error=google";
    return NextResponse.redirect(new URL(failurePath, request.url));
  }

  return NextResponse.redirect(data.url);
}
