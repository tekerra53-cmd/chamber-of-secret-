"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireApprovedMember } from "@/lib/require-member";
import type { SmashChoice } from "@/lib/smash";

const uuid = z.string().uuid();
const choiceSchema = z.enum(["smash", "pass"]);
const feedbackSchema = z.string().trim().max(300);

function refreshGame() {
  revalidatePath("/games/smash-or-pass");
  revalidatePath("/leaderboard");
  revalidatePath("/dashboard");
}

export async function castVote(entryId: string, choice: SmashChoice, feedback: string) {
  const parsedId = uuid.safeParse(entryId);
  const parsedChoice = choiceSchema.safeParse(choice);
  const parsedFeedback = feedbackSchema.safeParse(feedback);
  if (!parsedId.success || !parsedChoice.success || !parsedFeedback.success) {
    throw new Error("Invalid vote details");
  }

  const { supabase } = await requireApprovedMember("vote.cast", 100);
  const { data, error } = await supabase.rpc("cast_smash_vote", {
    p_entry_id: parsedId.data,
    p_choice: parsedChoice.data,
    p_feedback: parsedFeedback.data,
  });
  if (error || data !== true) {
    console.error("Smash vote failed", error?.message ?? "No vote was recorded");
    throw new Error("Could not record your vote");
  }
  refreshGame();
}
