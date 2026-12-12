"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireApprovedMember } from "@/lib/require-member";
import { createAdminSupabase } from "@/lib/supabase/admin";
import type { SmashChoice, SmashComment } from "@/lib/smash";

const uuid = z.string().uuid();
const choiceSchema = z.enum(["smash", "pass"]);
const mediaTypeSchema = z.enum(["photo", "video"]);

const photoExtensions = [".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"];
const videoExtensions = [".mp4", ".webm", ".mov", ".m4v"];

function refreshGame() {
  revalidatePath("/games/smash-or-pass");
  revalidatePath("/leaderboard");
  revalidatePath("/dashboard");
}

function mediaUrlSchema(mediaType: "photo" | "video") {
  return z
    .string()
    .trim()
    .url()
    .max(2048)
    .refine((value) => {
      const url = new URL(value);
      if (url.protocol !== "https:") return false;
      const path = url.pathname.toLowerCase();
      const extensions = mediaType === "photo" ? photoExtensions : videoExtensions;
      return extensions.some((extension) => path.endsWith(extension));
    }, "Use a direct https link to an image or video file");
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
  currentUserId: string,
) {
  const { data: entry, error } = await supabase
    .from("smash_entries")
    .select("id,user_id,season_id,is_visible")
    .eq("id", entryId)
    .single();
  if (error || !entry) throw new Error("That participant entry was not found");
  if (!entry.is_visible) throw new Error("That participant entry is not open for voting");
  if (entry.user_id === currentUserId) {
    throw new Error("Each soul is judged by the Chamber — you cannot vote on your own entry");
  }
  const seasonId = await openSeasonId(supabase);
  if (entry.season_id !== seasonId) throw new Error("That entry belongs to a closed season");
  return entry;
}

const entrySubmissionSchema = z.object({
  media_url: z.string().trim().min(1).max(2048),
  media_type: mediaTypeSchema,
  caption: z.string().trim().max(240).default(""),
});

export async function submitEntry(input: {
  media_url: string;
  media_type: "photo" | "video";
  caption: string;
}) {
  const parsed = entrySubmissionSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid entry details");
  const mediaUrl = mediaUrlSchema(parsed.data.media_type).safeParse(parsed.data.media_url);
  if (!mediaUrl.success) throw new Error(mediaUrl.error.issues[0]?.message ?? "Invalid media link");

  const { supabase, user } = await requireApprovedMember("entry.submit", 30);
  const seasonId = await openSeasonId(supabase);

  const { error } = await supabase.from("smash_entries").upsert(
    {
      season_id: seasonId,
      user_id: user.id,
      media_url: mediaUrl.data,
      media_type: parsed.data.media_type,
      caption: parsed.data.caption,
    },
    { onConflict: "season_id,user_id" },
  );
  if (error) {
    console.error("Smash entry failed", error.message);
    throw new Error("Could not enter this round. Check the smash_or_pass migration has been applied.");
  }
  refreshGame();
}

export async function withdrawEntry(entryId: string) {
  const parsedId = uuid.safeParse(entryId);
  if (!parsedId.success) throw new Error("Invalid entry");

  const { supabase, user } = await requireApprovedMember("entry.withdraw", 30);
  const { data: entry, error: entryError } = await supabase
    .from("smash_entries")
    .select("id,media_url")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .single();
  if (entryError || !entry) throw new Error("Your Smash or Pass entry was not found");

  const { error } = await supabase
    .from("smash_entries")
    .delete()
    .eq("id", entry.id)
    .eq("user_id", user.id);
  if (error) throw new Error("Could not withdraw your entry");

  try {
    const marker = "/object/public/smash-media/";
    const start = entry.media_url.indexOf(marker);
    if (start !== -1) {
      const path = decodeURIComponent(entry.media_url.slice(start + marker.length));
      await createAdminSupabase().storage.from("smash-media").remove([path]);
    }
  } catch {
    // The entry is gone; an orphaned storage object can be swept by the Council.
  }
  refreshGame();
}

export async function castVote(entryId: string, choice: SmashChoice) {
  const parsedId = uuid.safeParse(entryId);
  const parsedChoice = choiceSchema.safeParse(choice);
  if (!parsedId.success || !parsedChoice.success) throw new Error("Invalid vote");

  const { supabase, user } = await requireApprovedMember("vote.cast", 100);
  await playableEntry(supabase, parsedId.data, user.id);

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

const commentSchema = z.object({
  body: z.string().trim().min(1).max(500),
});

export async function addComment(entryId: string, body: string): Promise<SmashComment> {
  const parsedId = uuid.safeParse(entryId);
  const parsedBody = commentSchema.safeParse({ body });
  if (!parsedId.success || !parsedBody.success) throw new Error("Invalid comment");

  const { supabase, user, profile } = await requireApprovedMember("comment.add", 60);
  const { data: entry, error: entryError } = await supabase
    .from("smash_entries")
    .select("id,is_visible,user_id")
    .eq("id", parsedId.data)
    .single();
  if (entryError || !entry) throw new Error("That participant entry was not found");
  if (!entry.is_visible && entry.user_id !== user.id) {
    throw new Error("That participant entry is not open for comments");
  }

  const { data: created, error } = await supabase
    .from("smash_comments")
    .insert({ entry_id: parsedId.data, author_id: user.id, body: parsedBody.data.body })
    .select("id,created_at")
    .single();
  if (error || !created) throw new Error("Could not post your comment");

  refreshGame();
  return {
    id: created.id,
    author_id: user.id,
    authorUsername: profile.username,
    body: parsedBody.data.body,
    created_at: created.created_at,
  };
}

export async function deleteComment(commentId: string) {
  const parsedId = uuid.safeParse(commentId);
  if (!parsedId.success) throw new Error("Invalid comment");

  const { supabase, user } = await requireApprovedMember("comment.delete", 60);
  const { error } = await supabase
    .from("smash_comments")
    .delete()
    .eq("id", parsedId.data)
    .eq("author_id", user.id);
  if (error) throw new Error("Could not delete your comment");
  refreshGame();
}
