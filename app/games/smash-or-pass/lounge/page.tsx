import Link from "next/link";
import { SmashLounge } from "@/components/smash/smash-lounge";
import { LoungeShareButton } from "@/components/smash/lounge-share-button";
import { loadMemberPage } from "@/lib/member";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function SmashLoungePage() {
  const { supabase, user, profile } = await loadMemberPage();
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
    <main className={`lounge-page${room ? " lounge-page-active" : ""}`}>
      <header className="lounge-topbar">
        <Link aria-label="Back" className="lounge-back" href="/games/smash-or-pass">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6" /></svg>
        </Link>
        <p>Signed in as <strong>{profile.username}</strong></p>
        <LoungeShareButton />
      </header>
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
