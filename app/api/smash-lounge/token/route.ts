import { AccessToken } from "livekit-server-sdk";
import { NextResponse } from "next/server";
import { requireApprovedMember } from "@/lib/require-member";
import { createAdminSupabase } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const { user, profile } = await requireApprovedMember("smash-lounge.join", 30);
  const admin = createAdminSupabase();
  const roomId = new URL(request.url).searchParams.get("space");
  if (!roomId) return NextResponse.json({ error: "Choose a Space first." }, { status: 400 });
  const { data: room, error: roomError } = await admin
    .from("smash_lounge_rooms")
    .select("id,expires_at")
    .eq("id", roomId)
    .is("ended_at", null)
    .maybeSingle();
  if (roomError) throw new Error("Could not load the active Smash lounge");
  if (!room || new Date(room.expires_at).getTime() <= Date.now()) {
    return NextResponse.json({ error: "This Space is no longer live." }, { status: 404 });
  }

  const { data: controls, error: controlsError } = await admin
    .from("smash_lounge_participant_controls")
    .select("is_muted,removed_at")
    .eq("room_id", room.id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (controlsError) throw new Error("Could not check your lounge permissions");
  if (controls?.removed_at) {
    return NextResponse.json(
      { error: "The host removed you from this lounge." },
      { status: 403 },
    );
  }

  const liveKitUrl = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  if (!liveKitUrl || !apiKey || !apiSecret) {
    return NextResponse.json(
      { error: "Voice is not configured yet. Ask the administrator to add the LiveKit settings." },
      { status: 503 },
    );
  }

  const token = new AccessToken(apiKey, apiSecret, {
    identity: user.id,
    name: profile.username,
    ttl: "2h",
  });
  token.addGrant({
    roomJoin: true,
    room: `omoplay-space-${room.id}`,
    canPublish: !controls?.is_muted,
    canPublishData: false,
    canSubscribe: true,
  });
  return NextResponse.json({ url: liveKitUrl, token: await token.toJwt() });
}
