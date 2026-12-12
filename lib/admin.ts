import { headers } from "next/headers";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimitKey } from "@/lib/rate-limit-key";

export async function requireMainAdmin(action: string) {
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

  const { data: role, error: roleError } = await supabase
    .from("admin_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (roleError) throw new Error("Could not verify Council permissions");
  if (role?.role !== "main_admin") {
    throw new Error("Main Administrator permission required");
  }
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("status,username_set")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw new Error("Could not verify account setup");
  if (profile?.status !== "approved" || !profile.username_set) {
    throw new Error("Complete account setup before using Council tools");
  }

  const ip =
    requestHeaders.get("x-real-ip") ??
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  const key = rateLimitKey(`admin:${action}:${user.id}:${ip}`);
  const { data: allowed, error: rateError } = await supabase.rpc(
    "consume_rate_limit",
    { p_key: key, p_limit: 40, p_window_seconds: 3600 },
  );
  if (rateError) throw new Error("Could not verify Council action rate limit");
  if (allowed !== true) throw new Error("Too many Council actions. Try again later.");

  return { user, admin: createAdminSupabase() };
}

export async function writeAdminAudit(
  admin: ReturnType<typeof createAdminSupabase>,
  actorId: string,
  action: string,
  targetId: string | null,
  details: Record<string, string | number | null>,
) {
  const { error } = await admin.from("admin_audit_log").insert({
    actor_id: actorId,
    action,
    target_id: targetId,
    details,
  });
  if (error) {
    console.error("Could not write Council audit record", error.message);
    throw new Error("The change was made but its audit record could not be saved.");
  }
}
