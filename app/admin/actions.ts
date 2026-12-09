"use server";

import { revalidatePath } from "next/cache";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { headers } from "next/headers";
import { rateLimitKey } from "@/lib/rate-limit-key";

export async function reviewMembership(formData: FormData) {
  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin");
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  if (!origin || new URL(origin).host !== host) throw new Error("Invalid request origin");
  const userId = formData.get("userId");
  const status = formData.get("status");
  if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId) || !["approved", "rejected"].includes(String(status))) {
    throw new Error("Invalid membership decision");
  }

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Authentication required");

  const { data: role, error: roleError } = await supabase
    .from("admin_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (roleError) throw new Error("Could not verify Council permissions");
  if (role?.role !== "main_admin") throw new Error("Main Administrator permission required");

  const ip = requestHeaders.get("x-real-ip") ?? requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const key = rateLimitKey(`membership-review:${user.id}:${ip}`);
  const { data: allowed, error: rateError } = await supabase.rpc("consume_rate_limit", {
    p_key: key,
    p_limit: 30,
    p_window_seconds: 3600,
  });
  if (rateError) throw new Error("Could not verify Council action rate limit");
  if (allowed !== true) throw new Error("Too many Council actions. Try again later.");

  const admin = createAdminSupabase();
  const { error } = await admin.from("profiles").update({ status }).eq("id", userId).eq("status", "pending");
  if (error) throw new Error("Could not update membership status");
  revalidatePath("/admin");
}
