import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

export async function loadMemberPage() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("username,status,username_set,avatar_id")
    .eq("id", user.id)
    .single();
  if (profileError || !profile) throw new Error("Could not load your account profile");
  if (profile.status !== "approved") redirect("/pending");
  if (!profile.username_set) redirect("/choose-username");

  const { data: role, error: roleError } = await supabase
    .from("admin_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (roleError) throw new Error("Could not verify account access");

  return { supabase, user, profile, isAdmin: role?.role === "main_admin" };
}
