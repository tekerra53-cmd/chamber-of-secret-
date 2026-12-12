"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireApprovedMember } from "@/lib/require-member";
import { profileAvatars } from "@/lib/profile-avatars";

const avatarIdSchema = z.string().refine(
  (value) => profileAvatars.some((avatar) => avatar.id === value),
  "Choose one of the available avatars",
);

export async function saveProfileAvatar(formData: FormData) {
  const parsed = avatarIdSchema.safeParse(formData.get("avatarId"));
  if (!parsed.success) redirect("/profile?error=avatar");

  const { supabase } = await requireApprovedMember("profile.avatar.update");
  const { data, error } = await supabase.rpc("set_profile_avatar", {
    p_avatar_id: parsed.data,
  });
  if (error || data !== true) {
    console.error("Profile avatar update failed", error?.message ?? "No profile was updated");
    redirect("/profile?error=save");
  }

  revalidatePath("/profile");
  revalidatePath("/dashboard");
  revalidatePath("/games");
  revalidatePath("/games/smash-or-pass");
  revalidatePath("/leaderboard");
  redirect("/profile?saved=1");
}
