"use server";

import { z } from "zod";
import { requireApprovedMember } from "@/lib/require-member";

const uuidSchema = z.string().uuid();
const encryptedMessageSchema = z.object({
  recipientId: uuidSchema,
  ciphertext: z.string().min(1).max(12000),
  iv: z.string().min(1).max(64),
});

export async function sendFriendRequest(recipientId: string) {
  const parsedRecipientId = uuidSchema.safeParse(recipientId);
  if (!parsedRecipientId.success) throw new Error("Choose a valid member");
  const { supabase } = await requireApprovedMember("social.friend-request", 30);
  const { error } = await supabase.rpc("send_friend_request", {
    p_recipient_id: parsedRecipientId.data,
  });
  if (error) throw new Error(error.message);
}

export async function respondToFriendRequest(requestId: string, accept: boolean) {
  const parsedRequestId = uuidSchema.safeParse(requestId);
  if (!parsedRequestId.success || typeof accept !== "boolean") {
    throw new Error("Invalid friend request response");
  }
  const { supabase } = await requireApprovedMember("social.friend-request.respond", 60);
  const { error } = await supabase.rpc("respond_to_friend_request", {
    p_request_id: parsedRequestId.data,
    p_accept: accept,
  });
  if (error) throw new Error(error.message);
}

export async function sendEncryptedMessage(input: {
  recipientId: string;
  ciphertext: string;
  iv: string;
}) {
  const parsed = encryptedMessageSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid encrypted message");
  const { supabase, user } = await requireApprovedMember("social.message.send", 120);
  const { error } = await supabase.from("direct_messages").insert({
    sender_id: user.id,
    recipient_id: parsed.data.recipientId,
    ciphertext: parsed.data.ciphertext,
    iv: parsed.data.iv,
  });
  if (error) {
    console.error("Could not save an encrypted direct message", error.message);
    throw new Error("Could not send this encrypted message.");
  }
}
