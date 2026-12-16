import Link from "next/link";
import { MemberHeader } from "@/components/member-header";
import { loadMemberPage } from "@/lib/member";

export const dynamic = "force-dynamic";

export default async function DeathBySpeedHistoryPage() {
  const { supabase, profile, isAdmin } = await loadMemberPage();
  const { data: scores, error: scoresError } = await supabase
    .from("death_by_speed_scores")
    .select("season_id")
    .not("verified_at", "is", null)
    .limit(1000);
  if (scoresError) throw new Error("Could not load Death by Speed history");

  const seasonIds = [...new Set((scores ?? []).map((score) => score.season_id))];
  const { data: seasons, error: seasonsError } = seasonIds.length
    ? await supabase
        .from("seasons")
        .select("id,name,starts_at,ends_at")
        .in("id", seasonIds)
        .lte("ends_at", new Date().toISOString())
        .order("ends_at", { ascending: false })
    : { data: [], error: null };
  if (seasonsError) throw new Error("Could not load Death by Speed history");

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="games"
        avatarId={profile.avatar_id}
        eyebrow="The Arcade · Hall of Fame"
        isAdmin={isAdmin}
        subtitle="Final season records from Death by Speed."
        title="Death by Speed Hall of Fame"
        username={profile.username}
      />
      <section className="panel">
        <h2>Completed seasons</h2>
        {seasons?.length ? (
          <ul className="archive-list">
            {seasons.map((season) => (
              <li key={season.id}>
                <Link
                  className="button-secondary"
                  href={`/games/death-by-speed/leaderboard?season=${season.id}`}
                >
                  {season.name} · {new Date(season.starts_at).toLocaleDateString()} –{" "}
                  {new Date(season.ends_at).toLocaleDateString()} · View results
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Completed seasons with recorded runs will appear here.</p>
        )}
        <p><Link href="/games/death-by-speed">Back to Death by Speed</Link></p>
      </section>
    </main>
  );
}
