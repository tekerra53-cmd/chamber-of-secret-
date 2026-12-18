"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createLiveKitRoomService, getLiveKitConfig } from "@/lib/livekit";
import { requireApprovedMember } from "@/lib/require-member";
import { createAdminSupabase } from "@/lib/supabase/admin";

const uuid = z.string().uuid();
const roomNameSchema = z.string().trim().min(3).max(80);
const messageSchema = z.string().trim().min(1).max(500);
const reactionEmojiSchema = z.enum(["❤️", "😂", "🔥", "👏", "😮", "🥰"]);

function liveKitRoomName(roomId: string) {
  return `omoplay-space-${roomId}`;
}

async function requireRoomHost(roomId: string, userId: string) {
  const admin = createAdminSupabase();
  const { data: room, error } = await admin
    .from("smash_lounge_rooms")
    .select("id,name,host_id,expires_at")
    .eq("id", roomId)
    .is("ended_at", null)
    .maybeSingle();
  if (error) throw new Error("Could not verify the active lounge");
  if (!room || new Date(room.expires_at).getTime() <= Date.now()) throw new Error("This Space is no longer active");
  if (room.host_id !== userId) throw new Error("Only this lounge's host can do that");
  return { admin, room };
}

function refreshLounge() {
  revalidatePath("/lounge");
}

export async function createSmashLoungeRoom(name: string) {
  const parsedName = roomNameSchema.safeParse(name);
  if (!parsedName.success) throw new Error("Enter a lounge name between 3 and 80 characters");
  const { user } = await requireApprovedMember("space.create", 5);
  getLiveKitConfig();

  const admin = createAdminSupabase();
  const { data: room, error } = await admin
    .from("smash_lounge_rooms")
    .insert({ name: parsedName.data, host_id: user.id, expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString() })
    .select("id")
    .single();
  if (error || !room) {
    console.error("Could not start Smash lounge", error?.message);
    throw new Error("Could not start the live lounge");
  }
  refreshLounge();
  return room.id;
}

export async function extendSmashLoungeRoom(roomId: string) {
  if (!uuid.safeParse(roomId).success) throw new Error("Invalid Space");
  const { supabase } = await requireApprovedMember("space.extend", 5);
  const { error } = await supabase.rpc("extend_smash_lounge_room", { p_room_id: roomId });
  if (error) throw new Error(error.message);
  refreshLounge();
}

export async function postSmashLoungeMessage(
  roomId: string,
  body: string,
  replyToMessageId: string | null = null,
) {
  const parsedRoomId = uuid.safeParse(roomId);
  const parsedBody = messageSchema.safeParse(body);
  if (!parsedRoomId.success || !parsedBody.success) {
    throw new Error("Enter a message of 1 to 500 characters");
  }
  const parsedReplyId = replyToMessageId === null ? null : uuid.safeParse(replyToMessageId);
  if (parsedReplyId && !parsedReplyId.success) {
    throw new Error("Choose a valid message to reply to");
  }
  const { user, profile, supabase } = await requireApprovedMember("smash-lounge.message", 60);
  const { data: room, error: roomError } = await supabase
    .from("smash_lounge_rooms")
    .select("id,expires_at")
    .eq("id", parsedRoomId.data)
    .is("ended_at", null)
    .maybeSingle();
  if (roomError) throw new Error("Could not check whether the lounge is still open");
  if (!room || new Date(room.expires_at).getTime() <= Date.now()) throw new Error("This Space has ended");
  const { data: control, error: controlError } = await createAdminSupabase()
    .from("smash_lounge_participant_controls")
    .select("removed_at")
    .eq("room_id", room.id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (controlError) throw new Error("Could not check your chat permissions");
  if (control?.removed_at) throw new Error("The host removed you from this lounge");

  const parentMessageId = parsedReplyId?.data ?? null;
  if (parentMessageId) {
    const { data: parent, error: parentError } = await supabase
      .from("smash_lounge_messages")
      .select("id")
      .eq("id", parentMessageId)
      .eq("room_id", room.id)
      .is("moderated_at", null)
      .maybeSingle();
    if (parentError) throw new Error("Could not check the message you are replying to");
    if (!parent) throw new Error("That message can no longer be replied to");
  }

  const { data: message, error } = await supabase
    .from("smash_lounge_messages")
    .insert({
      room_id: room.id,
      author_id: user.id,
      body: parsedBody.data,
      reply_to_message_id: parentMessageId,
    })
    .select("id,room_id,author_id,body,created_at,reply_to_message_id")
    .single();
  if (error || !message) {
    console.error("Could not post Smash lounge message", error?.message);
    throw new Error("Could not post your message");
  }
  return { ...message, username: profile.username, moderated: false };
}

export async function toggleSmashLoungeReaction(
  roomId: string,
  messageId: string,
  emoji: string,
) {
  const parsedRoomId = uuid.safeParse(roomId);
  const parsedMessageId = uuid.safeParse(messageId);
  const parsedEmoji = reactionEmojiSchema.safeParse(emoji);
  if (!parsedRoomId.success || !parsedMessageId.success || !parsedEmoji.success) {
    throw new Error("Invalid lounge reaction");
  }

  const { user, supabase } = await requireApprovedMember("smash-lounge.react", 100);
  const { data: message, error: messageError } = await supabase
    .from("smash_lounge_messages")
    .select("id")
    .eq("id", parsedMessageId.data)
    .eq("room_id", parsedRoomId.data)
    .is("moderated_at", null)
    .maybeSingle();
  if (messageError) throw new Error("Could not check the message reaction");
  if (!message) throw new Error("That message is no longer available");

  const { data: existing, error: existingError } = await supabase
    .from("smash_lounge_message_reactions")
    .select("message_id")
    .eq("message_id", message.id)
    .eq("user_id", user.id)
    .eq("emoji", parsedEmoji.data)
    .maybeSingle();
  if (existingError) throw new Error("Could not load your reaction");

  if (existing) {
    const { error } = await supabase
      .from("smash_lounge_message_reactions")
      .delete()
      .eq("message_id", message.id)
      .eq("user_id", user.id)
      .eq("emoji", parsedEmoji.data);
    if (error) throw new Error("Could not remove your reaction");
    return { messageId: message.id, userId: user.id, emoji: parsedEmoji.data, active: false };
  }

  const { error } = await supabase.from("smash_lounge_message_reactions").insert({
    message_id: message.id,
    user_id: user.id,
    emoji: parsedEmoji.data,
  });
  if (error) throw new Error("Could not add your reaction");
  return { messageId: message.id, userId: user.id, emoji: parsedEmoji.data, active: true };
}

export async function moderateSmashLoungeParticipant(
  roomId: string,
  participantId: string,
  mute: boolean,
) {
  const parsedRoomId = uuid.safeParse(roomId);
  const parsedParticipantId = uuid.safeParse(participantId);
  if (!parsedRoomId.success || !parsedParticipantId.success || typeof mute !== "boolean") {
    throw new Error("Invalid lounge moderation request");
  }
  const { user } = await requireApprovedMember("smash-lounge.moderate", 40);
  if (parsedParticipantId.data === user.id) throw new Error("The host cannot moderate themselves");
  const { admin, room } = await requireRoomHost(parsedRoomId.data, user.id);
  const { data: previousControl, error: controlReadError } = await admin
    .from("smash_lounge_participant_controls")
    .select("removed_at")
    .eq("room_id", room.id)
    .eq("user_id", parsedParticipantId.data)
    .maybeSingle();
  if (controlReadError) throw new Error("Could not check this participant's lounge status");
  if (previousControl?.removed_at) throw new Error("A removed participant cannot be unmuted");

  const liveKit = createLiveKitRoomService();
  const rtcRoom = liveKitRoomName(room.id);
  const participants = await liveKit.listParticipants(rtcRoom);
  if (participants.some((participant) => participant.identity === parsedParticipantId.data)) {
    await liveKit.updateParticipant(rtcRoom, parsedParticipantId.data, {
      permission: {
        canSubscribe: true,
        canPublish: !mute,
        canPublishData: false,
      },
    });
  }

  const { error } = await admin
    .from("smash_lounge_participant_controls")
    .upsert(
      {
        room_id: room.id,
        user_id: parsedParticipantId.data,
        is_muted: mute,
        updated_by: user.id,
      },
      { onConflict: "room_id,user_id" },
    );
  if (error) throw new Error("Could not save this participant's lounge permissions");
  refreshLounge();
}

export async function removeSmashLoungeParticipant(roomId: string, participantId: string) {
  const parsedRoomId = uuid.safeParse(roomId);
  const parsedParticipantId = uuid.safeParse(participantId);
  if (!parsedRoomId.success || !parsedParticipantId.success) {
    throw new Error("Invalid participant removal request");
  }
  const { user } = await requireApprovedMember("smash-lounge.remove", 20);
  if (parsedParticipantId.data === user.id) throw new Error("The host cannot remove themselves");
  const { admin, room } = await requireRoomHost(parsedRoomId.data, user.id);
  const liveKit = createLiveKitRoomService();
  const rtcRoom = liveKitRoomName(room.id);

  const { error: controlError } = await admin
    .from("smash_lounge_participant_controls")
    .upsert(
      {
        room_id: room.id,
        user_id: parsedParticipantId.data,
        is_muted: true,
        removed_at: new Date().toISOString(),
        updated_by: user.id,
      },
      { onConflict: "room_id,user_id" },
    );
  if (controlError) throw new Error("Could not update this participant's lounge access");

  const participants = await liveKit.listParticipants(rtcRoom);
  if (participants.some((participant) => participant.identity === parsedParticipantId.data)) {
    await liveKit.removeParticipant(rtcRoom, parsedParticipantId.data);
  }
  refreshLounge();
}

export async function removeSmashLoungeMessage(roomId: string, messageId: string) {
  const parsedRoomId = uuid.safeParse(roomId);
  const parsedMessageId = uuid.safeParse(messageId);
  if (!parsedRoomId.success || !parsedMessageId.success) {
    throw new Error("Invalid lounge message moderation request");
  }
  const { user } = await requireApprovedMember("smash-lounge.moderate-message", 40);
  const { admin, room } = await requireRoomHost(parsedRoomId.data, user.id);
  const { error } = await admin
    .from("smash_lounge_messages")
    .update({
      body: "[Message removed by the host]",
      moderated_at: new Date().toISOString(),
      moderated_by: user.id,
    })
    .eq("id", parsedMessageId.data)
    .eq("room_id", room.id)
    .is("moderated_at", null);
  if (error) throw new Error("Could not remove the lounge message");
  refreshLounge();
}

export async function endSmashLounge(roomId: string) {
  const parsedRoomId = uuid.safeParse(roomId);
  if (!parsedRoomId.success) throw new Error("Invalid lounge");
  const { user } = await requireApprovedMember("smash-lounge.end", 5);
  const { admin, room } = await requireRoomHost(parsedRoomId.data, user.id);
  const liveKit = createLiveKitRoomService();
  const rtcRoom = liveKitRoomName(room.id);
  const activeRooms = await liveKit.listRooms([rtcRoom]);
  if (activeRooms.length) await liveKit.deleteRoom(rtcRoom);

  const { data: ended, error } = await admin
    .from("smash_lounge_rooms")
    .update({ ended_at: new Date().toISOString() })
    .eq("id", room.id)
    .is("ended_at", null)
    .select("id")
    .maybeSingle();
  if (error || !ended) throw new Error("Could not end the live lounge");
  refreshLounge();
}
