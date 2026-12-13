import Link from "next/link";
import { MemberHeader } from "@/components/member-header";
import { loadMemberPage } from "@/lib/member";

export const dynamic = "force-dynamic";

export default async function SmashOrPassHistoryPage() {
  const { supabase, profile, isAdmin } = await loadMemberPage();
  const { data: rounds, error: roundsError } = await supabase
    .from("smash_rounds")
    .select("id,name,starts_at,voting_closes_at")
    .lte("voting_closes_at", new Date().toISOString())
    .order("voting_closes_at", { ascending: false });
  if (roundsError) throw new Error("Could not load Smash or Pass round history");

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="leaderboard"
        avatarId={profile.avatar_id}
        eyebrow="The Arena · Hall of Fame"
        isAdmin={isAdmin}
        subtitle="Completed Smash or Pass rounds and their final standings."
        title="Smash or Pass Hall of Fame"
        username={profile.username}
      />

      <section className="panel">
        <h2>Smash or Pass history</h2>
        {rounds?.length ? (
          <ul className="archive-list">
            {rounds.map((round) => (
              <li key={round.id}>
                <Link
                  href={`/leaderboard?round=${round.id}`}
                  className="button-secondary"
                >
                  {round.name} · voting closed {new Date(round.voting_closes_at).toLocaleDateString()} · View final leaderboard
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Completed Smash or Pass rounds will appear here.</p>
        )}
        <p><Link href="/games/smash-or-pass">Back to Smash or Pass</Link></p>
      </section>
    </main>
  );
}
