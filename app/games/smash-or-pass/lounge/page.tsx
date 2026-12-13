import { MemberHeader } from "@/components/member-header";
import { SmashLounge } from "@/components/smash/smash-lounge";
import { loadMemberPage } from "@/lib/member";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function SmashLoungePage() {
  const { supabase, user, profile, isAdmin } = await loadMemberPage();
  const { data: room, error: roomError } = await supabase
    .from("smash_lounge_rooms")
    .select("id,name,host_id,created_at")
    .is("ended_at", null)
    .maybeSingle();
  if (roomError) throw new Error("Could not load the live Smash lounge");

  let hostName = "";
  let mutedUserIds: string[] = [];
  let isRemoved = false;
  if (room) {
    const [{ data: host, error: hostError }, { data: controls, error: controlsError }] =
      await Promise.all([
        supabase.from("profiles").select("username").eq("id", room.host_id).single(),
        createAdminSupabase()
          .from("smash_lounge_participant_controls")
          .select("user_id,is_muted,removed_at")
          .eq("room_id", room.id),
      ]);
    if (hostError) throw new Error("Could not load the lounge host");
    if (controlsError) throw new Error("Could not load lounge participant permissions");
    hostName = host.username;
    mutedUserIds = (controls ?? [])
      .filter((control) => control.is_muted && !control.removed_at)
      .map((control) => control.user_id);
    isRemoved = Boolean(controls?.some(
      (control) => control.user_id === user.id && control.removed_at,
    ));
  }

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="lounge"
        avatarId={profile.avatar_id}
        eyebrow="The Arena · Live lounge"
        isAdmin={isAdmin}
        subtitle="Join the voice room, share a laugh, and keep the live chat going."
        title="The Gist Room"
        username={profile.username}
      />
      <SmashLounge
        isHost={room?.host_id === user.id}
        isRemoved={isRemoved}
        mutedUserIds={mutedUserIds}
        room={room ? { ...room, hostName } : null}
        userId={user.id}
        username={profile.username}
      />
    </main>
  );
}
