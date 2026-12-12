"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireApprovedMember } from "@/lib/require-member";
import type { SmashChoice } from "@/lib/smash";

const uuid = z.string().uuid();
const choiceSchema = z.enum(["smash", "pass"]);

function refreshGame() {
  revalidatePath("/games/smash-or-pass");
  revalidatePath("/leaderboard");
  revalidatePath("/dashboard");
}

async function openSeasonId(supabase: Awaited<ReturnType<typeof requireApprovedMember>>["supabase"]) {
  const { data: season, error } = await supabase
    .from("seasons")
    .select("id")
    .is("archived_at", null)
    .maybeSingle();
  if (error) throw new Error("Could not load the open season");
  if (!season) throw new Error("No season is open for Smash or Pass right now");
  return season.id;
}

async function playableEntry(
  supabase: Awaited<ReturnType<typeof requireApprovedMember>>["supabase"],
  entryId: string,
) {
  const { data: entry, error } = await supabase
    .from("smash_entries")
    .select("id,season_id,is_visible")
    .eq("id", entryId)
    .single();
  if (error || !entry) throw new Error("That gallery card was not found");
  if (!entry.is_visible) throw new Error("That gallery card is not open for voting");
  const seasonId = await openSeasonId(supabase);
  if (entry.season_id !== seasonId) throw new Error("That entry belongs to a closed season");
  return entry;
}

export async function castVote(entryId: string, choice: SmashChoice) {
  const parsedId = uuid.safeParse(entryId);
  const parsedChoice = choiceSchema.safeParse(choice);
  if (!parsedId.success || !parsedChoice.success) throw new Error("Invalid vote");

  const { supabase, user } = await requireApprovedMember("vote.cast", 100);
  await playableEntry(supabase, parsedId.data);

  const { error } = await supabase.from("smash_votes").upsert(
    { entry_id: parsedId.data, voter_id: user.id, choice: parsedChoice.data },
    { onConflict: "entry_id,voter_id" },
  );
  if (error) {
    console.error("Smash vote failed", error.message);
    throw new Error("Could not record your vote");
  }
  refreshGame();
}
