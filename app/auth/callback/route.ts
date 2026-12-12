import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");

  if (code) {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("Authentication callback failed", error.message);
    } else {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError || !user) {
        console.error("Could not load user after authentication", userError?.message);
      } else {
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("status,username_set")
          .eq("id", user.id)
          .maybeSingle();
        if (profileError || !profile) {
          console.error("Could not load profile after authentication", profileError?.message);
        } else if (profile.status !== "approved") {
          return NextResponse.redirect(new URL("/pending", request.url));
        } else if (!profile.username_set) {
          return NextResponse.redirect(new URL("/choose-username", request.url));
        } else {
          const { data: role, error: roleError } = await supabase
            .from("admin_roles")
            .select("role")
            .eq("user_id", user.id)
            .maybeSingle();
          if (roleError) {
            console.error("Could not verify role after authentication", roleError.message);
          } else if (role?.role === "main_admin") {
            return NextResponse.redirect(new URL("/admin", request.url));
          } else {
            return NextResponse.redirect(new URL("/dashboard", request.url));
          }
        }
      }
    }
  }

  return NextResponse.redirect(new URL("/login?error=google", request.url));
}
