import Link from "next/link";
import { MemberHeader } from "@/components/member-header";
import { RunnerGame } from "@/components/death-by-speed/runner-game";
import { loadMemberPage } from "@/lib/member";

export const dynamic = "force-dynamic";

export default async function DeathBySpeedPage() {
  const { supabase, profile, isAdmin } = await loadMemberPage();
  const now = new Date().toISOString();
  const { data: season, error: seasonError } = await supabase
    .from("seasons")
    .select("id,name,starts_at,ends_at")
    .is("archived_at", null)
    .lte("starts_at", now)
    .gt("ends_at", now)
    .maybeSingle();
  if (seasonError) throw new Error("Could not load the current Death by Speed season");

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="games"
        avatarId={profile.avatar_id}
        eyebrow={`The Arcade · ${season?.name ?? "Unranked practice"}`}
        isAdmin={isAdmin}
        subtitle={
          season
            ? "Dodge the hazards, collect seals, and survive the rush. Your best verified run counts toward this season."
            : "Practice is always open between seasons. Practice scores are not added to the leaderboard."
        }
        title="Death by Speed"
        username={profile.username}
      />

      <div className="runner-links">
        <Link className="button-secondary" href="/games/death-by-speed/leaderboard">
          Season leaderboard
        </Link>
        <Link className="button-secondary" href="/games/death-by-speed/history">
          Hall of Fame
        </Link>
      </div>

      <RunnerGame
        initialBest={0}
        rankedAvailable={season !== null}
        seasonId={season?.id ?? null}
        seasonName={season?.name ?? "Unranked practice"}
      />

      {season ? (
        <section className="panel centered">
          <h2>Ranked season is open</h2>
          <p className="muted">Choose a ranked run above to submit a replay-verified score.</p>
          <Link className="button" href="/games/death-by-speed/leaderboard">View season leaderboard</Link>
        </section>
      ) : (
        <section className="panel centered">
          <h2>Practice track</h2>
          <p className="muted">
            You can play now. A new season will enable server-verified runs and ranked standings.
            Completed season results remain in the Hall of Fame.
          </p>
          <Link className="button" href="/games/death-by-speed/history">View past season results</Link>
        </section>
      )}
    </main>
  );
}
