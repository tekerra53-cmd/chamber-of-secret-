import { headers } from "next/headers";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimitKey } from "@/lib/rate-limit-key";

export async function requireApprovedMember(action: string, limit = 60) {
  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin");
  const host =
    requestHeaders.get("x-forwarded-host")?.split(",")[0]?.trim() ??
    requestHeaders.get("host");

  let originHost: string | null = null;
  try {
    originHost = origin ? new URL(origin).host : null;
  } catch {
    originHost = null;
  }
  if (!originHost || !host || originHost !== host) {
    throw new Error("Invalid request origin");
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) throw new Error("Authentication required");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("username,status,username_set")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw new Error("Could not verify account setup");
  if (profile?.status !== "approved" || !profile.username_set) {
    throw new Error("Complete account setup before entering the arena");
  }

  const ip =
    requestHeaders.get("x-real-ip") ??
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  const key = rateLimitKey(`game:${action}:${user.id}:${ip}`);
  const { data: allowed, error: rateError } = await supabase.rpc(
    "consume_rate_limit",
    { p_key: key, p_limit: limit, p_window_seconds: 3600 },
  );
  if (rateError) {
    console.error("Could not verify the action rate limit", {
      code: rateError.code,
      message: rateError.message,
    });
    throw new Error("Could not verify the action rate limit");
  }
  if (allowed !== true) throw new Error("Too many actions. Try again later.");

  return { supabase, user, profile };
}
