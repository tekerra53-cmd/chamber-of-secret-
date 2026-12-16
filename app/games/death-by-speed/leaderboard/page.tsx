import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { MemberHeader } from "@/components/member-header";
import { loadMemberPage } from "@/lib/member";

export const dynamic = "force-dynamic";

export default async function DeathBySpeedLeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string }>;
}) {
  const { supabase, profile, isAdmin } = await loadMemberPage();
  const params = await searchParams;
  const requestedSeason = params.season
    ? z.string().uuid().safeParse(params.season)
    : null;
  if (requestedSeason && !requestedSeason.success) redirect("/games/death-by-speed/leaderboard");

  const now = new Date().toISOString();
  const { data: season, error: seasonError } = requestedSeason
    ? await supabase
        .from("seasons")
        .select("id,name,starts_at,ends_at,archived_at")
        .eq("id", requestedSeason.data)
        .maybeSingle()
    : await supabase
        .from("seasons")
        .select("id,name,starts_at,ends_at,archived_at")
        .is("archived_at", null)
        .lte("starts_at", now)
        .gt("ends_at", now)
        .maybeSingle();
  if (seasonError) throw new Error("Could not load the Death by Speed season");
  if (
    requestedSeason &&
    season &&
    season.archived_at === null &&
    new Date(season.ends_at).getTime() > Date.now()
  ) {
    redirect("/games/death-by-speed/leaderboard");
  }

  const { data: scores, error: scoresError } = season
    ? await supabase
        .from("death_by_speed_scores")
        .select("user_id,best_score,best_seals,best_dodges,best_duration_ms,profiles(username)")
        .eq("season_id", season.id)
        .not("verified_at", "is", null)
        .order("best_score", { ascending: false })
        .order("best_duration_ms", { ascending: true })
        .limit(100)
    : { data: [], error: null };
  if (scoresError) throw new Error("Could not load Death by Speed standings");

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="games"
        avatarId={profile.avatar_id}
        eyebrow={`The Arcade · ${season?.name ?? "Between seasons"}`}
        isAdmin={isAdmin}
        subtitle="Ranked by each runner’s best season score. Ties go to the faster run."
        title={requestedSeason ? "Season Results" : "Death by Speed Leaderboard"}
        username={profile.username}
      />

      <p className="runner-links">
        <Link className="button-secondary" href="/games/death-by-speed">
          Play Death by Speed
        </Link>
        <Link className="button-secondary" href="/games/death-by-speed/history">
          Season history
        </Link>
      </p>

      {season ? (
        scores?.length ? (
          <section className="leaderboard-list" aria-label="Death by Speed standings">
            {scores.map((entry, index) => {
              const linkedProfile = Array.isArray(entry.profiles)
                ? entry.profiles[0]
                : entry.profiles;
              return (
                <article className="leader-row" key={entry.user_id}>
                  <div className="leader-rank">{index + 1}</div>
                  <div className="runner-rank-icon" aria-hidden="true">♟</div>
                  <div>
                    <h2 className="leader-name">{linkedProfile?.username ?? "Chamber member"}</h2>
                    <div className="leader-sub">
                      {entry.best_seals} seals · {entry.best_dodges} clean dodges
                    </div>
                  </div>
                  <div>
                    <div className="leader-percent">{entry.best_score.toLocaleString()}</div>
                    <div className="leader-counts">points</div>
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          <section className="panel centered">
            <h2>No records yet</h2>
            <p className="muted">Play a run to claim a place on this season’s board.</p>
            {season.archived_at === null && (
              <Link className="button" href="/games/death-by-speed">Start a run</Link>
            )}
          </section>
        )
      ) : (
        <section className="panel centered">
          <h2>No active season</h2>
          <p className="muted">Browse completed results in the Hall of Fame.</p>
          <Link className="button" href="/games/death-by-speed/history">View Hall of Fame</Link>
        </section>
      )}
    </main>
  );
}
