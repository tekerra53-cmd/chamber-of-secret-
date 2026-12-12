"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createServerSupabase } from "@/lib/supabase/server";

const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(24)
  .regex(/^[A-Za-z0-9_-]+$/);

async function redirectToAccountDestination(
  supabase: Awaited<ReturnType<typeof createServerSupabase>>,
  userId: string,
): Promise<never> {
  const { data: role, error } = await supabase
    .from("admin_roles")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error("Could not verify account role after username setup", error.message);
    throw new Error("Could not verify account access");
  }
  redirect(role?.role === "main_admin" ? "/admin" : "/dashboard");
}

export async function claimUsername(formData: FormData) {
  const parsed = usernameSchema.safeParse(formData.get("username"));
  if (!parsed.success) redirect("/choose-username?error=invalid");

  const supabase = await createServerSupabase();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("status,username_set")
    .eq("id", user.id)
    .single();
  if (profileError || !profile) {
    console.error("Could not load profile for username setup", profileError?.message);
    throw new Error("Could not load your account profile");
  }
  if (profile.status !== "approved") redirect("/pending");
  if (profile.username_set) await redirectToAccountDestination(supabase, user.id);

  const { data: claimed, error } = await supabase.rpc("claim_username", {
    p_username: parsed.data,
  });
  if (error) {
    console.error("Username claim failed", error.message);
    redirect("/choose-username?error=save");
  }
  if (claimed !== true) redirect("/choose-username?error=taken");

  await redirectToAccountDestination(supabase, user.id);
}
