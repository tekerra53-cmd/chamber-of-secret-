import Link from "next/link";
import { MemberHeader } from "@/components/member-header";
import { loadMemberPage } from "@/lib/member";

export const dynamic = "force-dynamic";

export default async function SmashOrPassHistoryPage() {
  const { supabase, profile, isAdmin } = await loadMemberPage();
  const { data: entries, error: entriesError } = await supabase
    .from("smash_entries")
    .select("season_id")
    .eq("is_visible", true);
  if (entriesError) throw new Error("Could not load Smash or Pass season history");

  const seasonIds = [...new Set((entries ?? []).map((entry) => entry.season_id))];
  const { data: seasons, error: seasonsError } = seasonIds.length
    ? await supabase
        .from("seasons")
        .select("id,name,starts_at,ends_at,voting_closes_at")
        .in("id", seasonIds)
        .lte("voting_closes_at", new Date().toISOString())
        .order("voting_closes_at", { ascending: false })
    : { data: [], error: null };
  if (seasonsError) throw new Error("Could not load Smash or Pass season history");

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="leaderboard"
        avatarId={profile.avatar_id}
        eyebrow="The Arena · Hall of Fame"
        isAdmin={isAdmin}
        subtitle="Completed Smash or Pass seasons and their final standings."
        title="Smash or Pass Hall of Fame"
        username={profile.username}
      />

      <section className="panel">
        <h2>Season history</h2>
        {seasons?.length ? (
          <ul className="archive-list">
            {seasons.map((season) => (
              <li key={season.id}>
                <Link
                  href={`/leaderboard?season=${season.id}`}
                  className="button-secondary"
                >
                  {season.name} · {new Date(season.starts_at).toLocaleDateString()} –{" "}
                  {new Date(season.ends_at).toLocaleDateString()} · View final leaderboard
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Completed Smash or Pass seasons will appear here.</p>
        )}
        <p><Link href="/games/smash-or-pass">Back to Smash or Pass</Link></p>
      </section>
    </main>
  );
}
