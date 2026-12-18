import Link from "next/link";
import { SmashLounge } from "@/components/smash/smash-lounge";
import { LoungeShareButton } from "@/components/smash/lounge-share-button";
import { loadMemberPage } from "@/lib/member";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function SpacePage({ searchParams }: { searchParams: Promise<{ space?: string }> }) {
  const { space } = await searchParams;
  const { supabase, user, profile } = await loadMemberPage();
  const now = new Date().toISOString();
  const { data: rooms, error: roomError } = await supabase
    .from("smash_lounge_rooms")
    .select("id,name,host_id,created_at,expires_at")
    .is("ended_at", null).gt("expires_at", now).order("created_at", { ascending: false });
  if (roomError) throw new Error("Could not load Spaces");
  const room = (rooms ?? []).find((candidate) => candidate.id === space) ?? rooms?.[0] ?? null;
  let hostName = "";
  let mutedUserIds: string[] = [];
  let isRemoved = false;
  if (room) {
    const [{ data: host, error: hostError }, { data: controls, error: controlsError }] = await Promise.all([
      supabase.from("profiles").select("username").eq("id", room.host_id).single(),
      createAdminSupabase().from("smash_lounge_participant_controls").select("user_id,is_muted,removed_at").eq("room_id", room.id),
    ]);
    if (hostError || controlsError) throw new Error("Could not load Space details");
    hostName = host.username;
    mutedUserIds = (controls ?? []).filter((control) => control.is_muted && !control.removed_at).map((control) => control.user_id);
    isRemoved = Boolean(controls?.some((control) => control.user_id === user.id && control.removed_at));
  }
  return <main className={`lounge-page${room ? " lounge-page-active" : ""}`}>
    <header className="lounge-topbar"><Link aria-label="Back" className="lounge-back" href="/dashboard">←</Link><p><strong>OmoPlay Space</strong></p><LoungeShareButton /></header>
    {(rooms?.length ?? 0) > 1 && <nav className="space-directory" aria-label="Live Spaces">{rooms?.map((item) => <Link className={item.id === room?.id ? "active" : ""} href={`/lounge?space=${item.id}`} key={item.id}>{item.name}</Link>)}</nav>}
    <SmashLounge isHost={room?.host_id === user.id} isRemoved={isRemoved} mutedUserIds={mutedUserIds} room={room ? { ...room, hostName } : null} userId={user.id} username={profile.username} />
  </main>;
}
