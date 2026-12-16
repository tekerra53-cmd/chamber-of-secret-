import { GameLibrary } from "@/components/game-library";
import { MemberHeader } from "@/components/member-header";
import { loadMemberPage } from "@/lib/member";
import { fetchSmashRound } from "@/lib/smash";

export const dynamic = "force-dynamic";

export default async function GamesPage() {
  const { supabase, profile, isAdmin } = await loadMemberPage();
  const now = new Date().toISOString();
  const [smashRound, seasonResult] = await Promise.all([
    fetchSmashRound(supabase),
    supabase
      .from("seasons")
      .select("id")
      .is("archived_at", null)
      .lte("starts_at", now)
      .gt("ends_at", now)
      .maybeSingle(),
  ]);
  if (seasonResult.error) throw new Error("Could not load the current season");

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="games"
        avatarId={profile.avatar_id}
        eyebrow="Game library"
        isAdmin={isAdmin}
        subtitle="Pick a game below. Each card tells you how it works and whether it is ready to play."
        title="Games"
        username={profile.username}
      />
      <GameLibrary
        seasonActive={seasonResult.data !== null}
        smashStatus={smashRound.pollStatus}
      />
    </main>
  );
}
