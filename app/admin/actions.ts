"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMainAdmin, writeAdminAudit } from "@/lib/admin";
import { parseNigeriaDateTime } from "@/lib/nigeria-time";

const uuid = z.string().uuid();
const profileSchema = z.object({
  userId: uuid,
  username: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_-]+$/),
  status: z.enum(["approved", "suspended"]),
});

function value(formData: FormData, key: string) {
  const item = formData.get(key);
  return typeof item === "string" ? item : "";
}

function refreshAdmin() {
  revalidatePath("/admin");
  revalidatePath("/dashboard");
  revalidatePath("/games");
  revalidatePath("/games/smash-or-pass");
  revalidatePath("/games/smash-or-pass/history");
  revalidatePath("/leaderboard");
}

export async function updateMember(formData: FormData) {
  const parsed = profileSchema.safeParse({
    userId: value(formData, "userId"),
    username: value(formData, "username"),
    status: value(formData, "status"),
  });
  if (!parsed.success) throw new Error("Invalid member details");

  const { user, admin } = await requireMainAdmin("member.update");
  const { data: before, error: beforeError } = await admin
    .from("profiles")
    .select("username,status")
    .eq("id", parsed.data.userId)
    .single();
  if (beforeError || !before) throw new Error("Member profile was not found");
  if (parsed.data.status !== "approved") {
    const { data: role, error: roleError } = await admin
      .from("admin_roles")
      .select("role")
      .eq("user_id", parsed.data.userId)
      .maybeSingle();
    if (roleError) throw new Error("Could not verify the member's Council role");
    if (role?.role === "main_admin") {
      throw new Error("A main administrator must remain approved");
    }
  }

  const { error } = await admin
    .from("profiles")
    .update({ username: parsed.data.username, status: parsed.data.status })
    .eq("id", parsed.data.userId);
  if (error) throw new Error("Could not update member profile");

  await writeAdminAudit(admin, user.id, "member.updated", parsed.data.userId, {
    old_username: before.username,
    username: parsed.data.username,
    old_status: before.status,
    status: parsed.data.status,
  });
  refreshAdmin();
}

export async function updateAdminRole(formData: FormData) {
  const userId = uuid.safeParse(value(formData, "userId"));
  const role = z.enum(["player", "moderator", "main_admin"]).safeParse(value(formData, "role"));
  if (!userId.success || !role.success) throw new Error("Invalid role assignment");

  const { user, admin } = await requireMainAdmin("role.update");
  const { error } = await admin.rpc("admin_set_role", {
    p_actor_id: user.id,
    p_target_id: userId.data,
    p_role: role.data === "player" ? null : role.data,
  });
  if (error) {
    console.error("Role update failed", error.message);
    throw new Error("Could not update the member role. Check the Council migration and last-admin rule.");
  }
  refreshAdmin();
}

const seasonDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const nigeriaDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

function parseSeasonDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error("Enter a valid season date");
  }
  return date;
}

function seasonDates(startDate: string, endDate: string) {
  const startsAt = parseSeasonDate(startDate);
  const endsAt = parseSeasonDate(endDate);
  if (
    endsAt.getTime() - startsAt.getTime() !== 14 * 24 * 60 * 60 * 1000
  ) {
    throw new Error("A season must run for exactly 14 days");
  }
  return { starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString() };
}

export async function createSeason(formData: FormData) {
  const name = z.string().trim().min(1).max(80).safeParse(value(formData, "name"));
  const startDate = seasonDate.safeParse(value(formData, "startDate"));
  const votingOpensAt = nigeriaDateTime.safeParse(value(formData, "votingOpensAt"));
  const votingClosesAt = nigeriaDateTime.safeParse(value(formData, "votingClosesAt"));
  if (!name.success || !startDate.success || !votingOpensAt.success || !votingClosesAt.success) {
    throw new Error("Invalid season or voting schedule");
  }

  const { user, admin } = await requireMainAdmin("season.create");
  const startsAt = parseSeasonDate(startDate.data);
  const opensAt = parseNigeriaDateTime(votingOpensAt.data);
  const closesAt = parseNigeriaDateTime(votingClosesAt.data);
  if (closesAt.getTime() <= opensAt.getTime()) {
    throw new Error("Voting must close after it opens");
  }
  const dates = {
    starts_at: startsAt.toISOString(),
    ends_at: new Date(startsAt.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    voting_opens_at: opensAt.toISOString(),
    voting_closes_at: closesAt.toISOString(),
  };
  const { data, error } = await admin
    .from("seasons")
    .insert({ name: name.data, ...dates })
    .select("id")
    .single();
  if (error || !data) throw new Error("Could not create season. Archive the current season first.");

  await writeAdminAudit(admin, user.id, "season.created", data.id, {
    name: name.data,
    starts_at: dates.starts_at,
    ends_at: dates.ends_at,
    voting_opens_at: dates.voting_opens_at,
    voting_closes_at: dates.voting_closes_at,
  });
  refreshAdmin();
}

export async function updateSeason(formData: FormData) {
  const seasonId = uuid.safeParse(value(formData, "seasonId"));
  const name = z.string().trim().min(1).max(80).safeParse(value(formData, "name"));
  const startDate = seasonDate.safeParse(value(formData, "startDate"));
  const endDate = seasonDate.safeParse(value(formData, "endDate"));
  if (!seasonId.success || !name.success || !startDate.success || !endDate.success) {
    throw new Error("Invalid season details");
  }
  const dates = seasonDates(startDate.data, endDate.data);
  const { user, admin } = await requireMainAdmin("season.update");
  const { data: updated, error } = await admin
    .from("seasons")
    .update({ name: name.data, ...dates })
    .eq("id", seasonId.data)
    .is("archived_at", null)
    .select("id")
    .single();
  if (error || !updated) throw new Error("Could not update the season");
  await writeAdminAudit(admin, user.id, "season.updated", updated.id, {
    name: name.data,
    starts_at: dates.starts_at,
    ends_at: dates.ends_at,
  });
  refreshAdmin();
}

export async function createSmashRound(formData: FormData) {
  const name = z.string().trim().min(1).max(80).safeParse(value(formData, "name"));
  const startDate = seasonDate.safeParse(value(formData, "startDate"));
  const votingOpensAt = nigeriaDateTime.safeParse(value(formData, "votingOpensAt"));
  const votingClosesAt = nigeriaDateTime.safeParse(value(formData, "votingClosesAt"));
  if (!name.success || !startDate.success || !votingOpensAt.success || !votingClosesAt.success) {
    throw new Error("Invalid Smash round or voting schedule");
  }
  const startsAt = parseSeasonDate(startDate.data);
  const opensAt = parseNigeriaDateTime(votingOpensAt.data);
  const closesAt = parseNigeriaDateTime(votingClosesAt.data);
  if (opensAt.getTime() < startsAt.getTime()) {
    throw new Error("Voting cannot open before the Smash round starts");
  }
  if (closesAt.getTime() <= opensAt.getTime()) {
    throw new Error("Voting must close after it opens");
  }

  const { user, admin } = await requireMainAdmin("smash.round.create");
  const { data: openRound, error: openRoundError } = await admin
    .from("smash_rounds")
    .select("id")
    .is("archived_at", null)
    .maybeSingle();
  if (openRoundError) throw new Error("Could not check for an open Smash round");
  if (openRound) throw new Error("Archive the current Smash round before starting another");

  const { data: round, error: createError } = await admin
    .from("smash_rounds")
    .insert({
      name: name.data,
      starts_at: startsAt.toISOString(),
      voting_opens_at: opensAt.toISOString(),
      voting_closes_at: closesAt.toISOString(),
      created_by: user.id,
    })
    .select("id")
    .single();
  if (createError || !round) {
    console.error("Could not create Smash or Pass round", createError?.message);
    throw new Error("Could not start the Smash or Pass round");
  }

  await writeAdminAudit(admin, user.id, "smash.round.created", round.id, {
    name: name.data,
    starts_at: startsAt.toISOString(),
    voting_opens_at: opensAt.toISOString(),
    voting_closes_at: closesAt.toISOString(),
  });
  refreshAdmin();
}

export async function updateSmashVotingSchedule(formData: FormData) {
  const roundId = uuid.safeParse(value(formData, "roundId"));
  const votingOpensAt = nigeriaDateTime.safeParse(value(formData, "votingOpensAt"));
  const votingClosesAt = nigeriaDateTime.safeParse(value(formData, "votingClosesAt"));
  if (!roundId.success || !votingOpensAt.success || !votingClosesAt.success) {
    throw new Error("Invalid voting schedule");
  }
  const opensAt = parseNigeriaDateTime(votingOpensAt.data);
  const closesAt = parseNigeriaDateTime(votingClosesAt.data);
  if (closesAt.getTime() <= opensAt.getTime()) {
    throw new Error("Voting must close after it opens");
  }

  const { user, admin } = await requireMainAdmin("smash.poll.schedule");
  const { data: updated, error } = await admin
    .from("smash_rounds")
    .update({
      voting_opens_at: opensAt.toISOString(),
      voting_closes_at: closesAt.toISOString(),
    })
    .eq("id", roundId.data)
    .is("archived_at", null)
    .gt("voting_closes_at", new Date().toISOString())
    .select("id")
    .maybeSingle();
  if (error || !updated) {
    throw new Error("Could not update the voting schedule. A closed poll cannot be reopened.");
  }

  await writeAdminAudit(admin, user.id, "smash.poll.scheduled", updated.id, {
    voting_opens_at: opensAt.toISOString(),
    voting_closes_at: closesAt.toISOString(),
  });
  refreshAdmin();
}

export async function archiveSmashRound(formData: FormData) {
  const roundId = uuid.safeParse(value(formData, "roundId"));
  if (!roundId.success) throw new Error("Invalid Smash round");
  const { user, admin } = await requireMainAdmin("smash.round.archive");
  const { data: round, error: roundError } = await admin
    .from("smash_rounds")
    .select("id,name,voting_closes_at")
    .eq("id", roundId.data)
    .is("archived_at", null)
    .maybeSingle();
  if (roundError || !round) throw new Error("Open Smash round was not found");
  if (new Date(round.voting_closes_at).getTime() > Date.now()) {
    throw new Error("Close the Smash poll before archiving this round");
  }

  const { data: archived, error: archiveError } = await admin
    .from("smash_rounds")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", round.id)
    .is("archived_at", null)
    .select("id")
    .single();
  if (archiveError || !archived) throw new Error("Could not archive the Smash round");

  await writeAdminAudit(admin, user.id, "smash.round.archived", round.id, { name: round.name });
  refreshAdmin();
}

export async function archiveSeason(formData: FormData) {
  const seasonId = uuid.safeParse(value(formData, "seasonId"));
  if (!seasonId.success) throw new Error("Invalid season");
  const { user, admin } = await requireMainAdmin("season.archive");
  const { data: season, error: seasonError } = await admin
    .from("seasons")
    .select("id,name,ends_at,voting_closes_at")
    .eq("id", seasonId.data)
    .is("archived_at", null)
    .single();
  if (seasonError || !season) throw new Error("Open season was not found");
  if (
    new Date(season.ends_at).getTime() > Date.now() ||
    new Date(season.voting_closes_at).getTime() > Date.now()
  ) {
    throw new Error("A season cannot be archived before both the season and poll have ended");
  }
  const { data, error } = await admin
    .from("seasons")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", seasonId.data)
    .is("archived_at", null)
    .select("id,name")
    .single();
  if (error || !data) throw new Error("Could not archive the season");
  await writeAdminAudit(admin, user.id, "season.archived", data.id, { name: data.name });
  refreshAdmin();
}

const teamSchema = z.object({
  name: z.string().trim().min(1).max(50),
  emblem: z.string().trim().min(1).max(8),
  description: z.string().trim().max(500),
});

export async function createTeam(formData: FormData) {
  const parsed = teamSchema.safeParse({
    name: value(formData, "name"),
    emblem: value(formData, "emblem"),
    description: value(formData, "description"),
  });
  if (!parsed.success) throw new Error("Invalid team details");
  const { user, admin } = await requireMainAdmin("team.create");
  const { data: season, error: seasonError } = await admin
    .from("seasons")
    .select("id")
    .is("archived_at", null)
    .maybeSingle();
  if (seasonError || !season) throw new Error("Create an open season before adding teams");
  const { data, error } = await admin
    .from("teams")
    .insert({ ...parsed.data, season_id: season.id })
    .select("id")
    .single();
  if (error || !data) throw new Error("Could not create the team");
  await writeAdminAudit(admin, user.id, "team.created", data.id, {
    name: parsed.data.name,
    season_id: season.id,
  });
  refreshAdmin();
}

export async function updateTeam(formData: FormData) {
  const teamId = uuid.safeParse(value(formData, "teamId"));
  const captainValue = value(formData, "captainId");
  const captainId = captainValue ? uuid.safeParse(captainValue) : null;
  const parsed = teamSchema.safeParse({
    name: value(formData, "name"),
    emblem: value(formData, "emblem"),
    description: value(formData, "description"),
  });
  if (!teamId.success || !parsed.success || (captainId && !captainId.success)) {
    throw new Error("Invalid team details");
  }

  const { user, admin } = await requireMainAdmin("team.update");
  const { data: existingTeam, error: teamError } = await admin
    .from("teams")
    .select("season_id")
    .eq("id", teamId.data)
    .single();
  if (teamError || !existingTeam) throw new Error("Team was not found");
  const { data: openSeason, error: seasonError } = await admin
    .from("seasons")
    .select("id")
    .eq("id", existingTeam.season_id)
    .is("archived_at", null)
    .maybeSingle();
  if (seasonError || !openSeason) {
    throw new Error("Only teams in the open season can be edited");
  }
  const selectedCaptain = captainId?.success ? captainId.data : null;
  if (selectedCaptain) {
    const { data: membership, error: membershipError } = await admin
      .from("team_members")
      .select("user_id")
      .eq("team_id", teamId.data)
      .eq("user_id", selectedCaptain)
      .maybeSingle();
    if (membershipError || !membership) {
      throw new Error("The team captain must be assigned to this team");
    }
  }

  const { error } = await admin
    .from("teams")
    .update({ ...parsed.data, captain_id: selectedCaptain })
    .eq("id", teamId.data);
  if (error) throw new Error("Could not update the team");
  await writeAdminAudit(admin, user.id, "team.updated", teamId.data, {
    name: parsed.data.name,
    captain_id: selectedCaptain,
  });
  refreshAdmin();
}

export async function assignMemberToTeam(formData: FormData) {
  const userId = uuid.safeParse(value(formData, "userId"));
  const teamValue = value(formData, "teamId");
  const teamId = teamValue ? uuid.safeParse(teamValue) : null;
  if (!userId.success || (teamId && !teamId.success)) throw new Error("Invalid team assignment");
  const { user, admin } = await requireMainAdmin("team.assign");
  const { error } = await admin.rpc("admin_assign_member_to_team", {
    p_actor_id: user.id,
    p_user_id: userId.data,
    p_team_id: teamId?.success ? teamId.data : null,
  });
  if (error) {
    console.error("Team assignment failed", error.message);
    throw new Error("Could not update team assignment. Check that the season is open.");
  }
  refreshAdmin();
}

const announcementSchema = z.object({
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(5000),
  published: z.enum(["draft", "published"]),
});

export async function saveAnnouncement(formData: FormData) {
  const announcementIdValue = value(formData, "announcementId");
  const announcementId = announcementIdValue ? uuid.safeParse(announcementIdValue) : null;
  const parsed = announcementSchema.safeParse({
    title: value(formData, "title"),
    body: value(formData, "body"),
    published: value(formData, "published"),
  });
  if ((announcementId && !announcementId.success) || !parsed.success) {
    throw new Error("Invalid announcement details");
  }

  const { user, admin } = await requireMainAdmin("announcement.save");
  const payload = {
    title: parsed.data.title,
    body: parsed.data.body,
    published_at: parsed.data.published === "published" ? new Date().toISOString() : null,
    created_by: user.id,
  };
  if (announcementId?.success) {
    const { data: updated, error } = await admin
      .from("announcements")
      .update({
        title: payload.title,
        body: payload.body,
        published_at: payload.published_at,
      })
      .eq("id", announcementId.data)
      .select("id")
      .single();
    if (error || !updated) throw new Error("Could not update the announcement");
    await writeAdminAudit(admin, user.id, "announcement.updated", updated.id, {
      title: payload.title,
      published: parsed.data.published,
    });
  } else {
    const { data, error } = await admin
      .from("announcements")
      .insert(payload)
      .select("id")
      .single();
    if (error || !data) throw new Error("Could not create the announcement");
    await writeAdminAudit(admin, user.id, "announcement.created", data.id, {
      title: payload.title,
      published: parsed.data.published,
    });
  }
  refreshAdmin();
}

const smashUploadSchema = z.object({
  path: z.string().min(1).max(500),
  mediaType: z.enum(["photo", "video"]),
  caption: z.string().trim().max(240),
});

export async function publishSmashEntry(input: {
  path: string;
  mediaType: "photo" | "video";
  caption: string;
}) {
  const parsed = smashUploadSchema.safeParse(input);
  if (!parsed.success) throw new Error("Choose a valid photo or video to publish");

  const { user, admin } = await requireMainAdmin("smash.entry.create");
  const { data: round, error: roundError } = await admin
    .from("smash_rounds")
    .select("id,voting_closes_at")
    .is("archived_at", null)
    .maybeSingle();
  if (roundError) throw new Error("Could not load the open Smash round");
  if (!round) throw new Error("Start a Smash or Pass round before publishing media");
  if (new Date(round.voting_closes_at).getTime() <= Date.now()) {
    throw new Error("The poll has closed; gallery entries can no longer be changed");
  }

  const folder = `${user.id}/${round.id}`;
  const prefix = `${folder}/`;
  if (!parsed.data.path.startsWith(prefix)) throw new Error("Invalid media upload path");
  const fileName = parsed.data.path.slice(prefix.length);
  const extension = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();
  const photoExtensions = [".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"];
  const videoExtensions = [".mp4", ".webm", ".mov", ".m4v"];
  const allowedExtensions = parsed.data.mediaType === "photo" ? photoExtensions : videoExtensions;
  if (
    !uuid.safeParse(fileName.slice(0, -extension.length)).success ||
    !allowedExtensions.includes(extension)
  ) {
    throw new Error("The uploaded file type is not supported");
  }

  const { data: objects, error: storageError } = await admin.storage
    .from("smash-media")
    .list(folder, { limit: 10, search: fileName });
  if (storageError || !objects?.some((object) => object.name === fileName)) {
    throw new Error("The uploaded media could not be found");
  }

  const mediaUrl = admin.storage.from("smash-media").getPublicUrl(parsed.data.path).data.publicUrl;
  const { data: entry, error: insertError } = await admin
    .from("smash_entries")
    .insert({
      season_id: null,
      round_id: round.id,
      uploaded_by: user.id,
      media_url: mediaUrl,
      media_type: parsed.data.mediaType,
      caption: parsed.data.caption,
    })
    .select("id")
    .single();
  if (insertError || !entry) {
    console.error("Smash media publish failed", insertError?.message);
    const { error: cleanupError } = await admin.storage
      .from("smash-media")
      .remove([parsed.data.path]);
    if (cleanupError) console.error("Could not clean up unpublished Smash media", cleanupError.message);
    throw new Error("Could not publish the Smash or Pass media");
  }

  try {
    await writeAdminAudit(admin, user.id, "smash.entry.created", entry.id, {
      round_id: round.id,
      media_type: parsed.data.mediaType,
    });
  } catch (caught) {
    const { error: rollbackError } = await admin
      .from("smash_entries")
      .delete()
      .eq("id", entry.id);
    if (rollbackError) console.error("Could not roll back unpublished Smash entry", rollbackError.message);
    const { error: cleanupError } = await admin.storage
      .from("smash-media")
      .remove([parsed.data.path]);
    if (cleanupError) console.error("Could not clean up unpublished Smash media", cleanupError.message);
    throw caught;
  }

  revalidatePath("/admin");
  revalidatePath("/games/smash-or-pass");
  revalidatePath("/leaderboard");
}

export async function setSmashEntryVisibility(formData: FormData) {
  const entryId = uuid.safeParse(value(formData, "entryId"));
  const visible = z.enum(["true", "false"]).safeParse(value(formData, "visible"));
  if (!entryId.success || !visible.success) throw new Error("Invalid Smash or Pass entry");

  const { user, admin } = await requireMainAdmin("smash.entry.visibility");
  const { data: existingEntry, error: existingEntryError } = await admin
    .from("smash_entries")
    .select("id,round_id")
    .eq("id", entryId.data)
    .single();
  if (existingEntryError || !existingEntry) {
    throw new Error("Could not find the Smash or Pass entry");
  }
  const { data: round, error: roundError } = await admin
    .from("smash_rounds")
    .select("voting_closes_at")
    .eq("id", existingEntry.round_id)
    .single();
  if (roundError || !round) throw new Error("Could not load the Smash or Pass round");
  if (new Date(round.voting_closes_at).getTime() <= Date.now()) {
    throw new Error("The poll has closed; gallery entries can no longer be changed");
  }
  const nextVisible = visible.data === "true";
  const { data: entry, error } = await admin
    .from("smash_entries")
    .update({ is_visible: nextVisible })
    .eq("id", entryId.data)
    .select("id,uploaded_by,media_type")
    .single();
  if (error || !entry) throw new Error("Could not update the Smash or Pass entry");

  await writeAdminAudit(
    admin,
    user.id,
    nextVisible ? "smash.entry.restored" : "smash.entry.hidden",
    entry.id,
    { uploaded_by: entry.uploaded_by, media_type: entry.media_type },
  );
  refreshAdmin();
}

export async function deleteSmashComment(formData: FormData) {
  const commentId = uuid.safeParse(value(formData, "commentId"));
  if (!commentId.success) throw new Error("Invalid Smash or Pass comment");

  const { user, admin } = await requireMainAdmin("smash.comment.delete");
  const { data: comment, error: commentError } = await admin
    .from("smash_comments")
    .select("id,entry_id,author_id")
    .eq("id", commentId.data)
    .single();
  if (commentError || !comment) throw new Error("Smash or Pass comment was not found");

  const { error } = await admin.from("smash_comments").delete().eq("id", comment.id);
  if (error) throw new Error("Could not delete the Smash or Pass comment");

  await writeAdminAudit(admin, user.id, "smash.comment.deleted", comment.id, {
    entry_id: comment.entry_id,
    author_id: comment.author_id,
  });
  refreshAdmin();
}
