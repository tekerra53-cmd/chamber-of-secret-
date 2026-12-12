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
  if (profile.username_set) redirect("/dashboard");

  const { data: claimed, error } = await supabase.rpc("claim_username", {
    p_username: parsed.data,
  });
  if (error) {
    console.error("Username claim failed", error.message);
    redirect("/choose-username?error=save");
  }
  if (claimed !== true) redirect("/choose-username?error=taken");

  redirect("/dashboard");
}
