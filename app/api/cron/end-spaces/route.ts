import { NextResponse } from "next/server";
import { createLiveKitRoomService } from "@/lib/livekit";
import { createAdminSupabase } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const admin = createAdminSupabase();
  const { data: expired, error } = await admin.from("smash_lounge_rooms")
    .select("id").is("ended_at", null).lte("expires_at", new Date().toISOString());
  if (error) return NextResponse.json({ error: "Could not find expired Spaces" }, { status: 500 });
  const liveKit = expired?.length ? createLiveKitRoomService() : null;
  for (const room of expired ?? []) {
    const { data: ended } = await admin.from("smash_lounge_rooms").update({ ended_at: new Date().toISOString() })
      .eq("id", room.id).is("ended_at", null).select("id").maybeSingle();
    if (!ended) continue;
    const rooms = await liveKit?.listRooms([`omoplay-space-${room.id}`]);
    if (rooms?.length && liveKit) await liveKit.deleteRoom(`omoplay-space-${room.id}`);
  }
  return NextResponse.json({ ended: expired?.length ?? 0 });
}
