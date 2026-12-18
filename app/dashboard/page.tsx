import { GameLibrary } from "@/components/game-library";
import { MemberHeader } from "@/components/member-header";
import { loadMemberPage } from "@/lib/member";
import { fetchSmashRound } from "@/lib/smash";

export default async function DashboardPage() {
  const { supabase, profile, isAdmin } = await loadMemberPage();
  const now = new Date().toISOString();
  const [smashRound, seasonResult, announcementsResult, ludoResults] = await Promise.all([
    fetchSmashRound(supabase),
    supabase
      .from("seasons")
      .select("id")
      .is("archived_at", null)
      .lte("starts_at", now)
      .gt("ends_at", now)
      .maybeSingle(),
    supabase
      .from("announcements")
      .select("id,title,body,published_at")
      .not("published_at", "is", null)
      .order("published_at", { ascending: false })
      .limit(5),
    supabase
      .from("ludo_match_posts")
      .select("id,winner_username,opponents,created_at")
      .order("created_at", { ascending: false })
      .limit(6),
  ]);
  if (seasonResult.error) throw new Error("Could not load the current season");
  if (announcementsResult.error) throw new Error("Could not load announcements");

  return <main className="dashboard game-texture">
    <MemberHeader
      active="home"
      avatarId={profile.avatar_id}
      eyebrow="A private gaming community"
      isAdmin={isAdmin}
      subtitle="Play. Connect. Compete."
      title={`Welcome back, ${profile.username}`}
      username={profile.username}
    />
    <section className="panel dashboard-updates" id="omoplay-feed" aria-labelledby="dashboard-updates-title">
      <div className="dashboard-feed-heading">
        <h2 id="dashboard-updates-title">OmoPlay Feed</h2>
        <span className="dashboard-feed-label">Community updates</span>
      </div>
      {announcementsResult.data?.length ? (
        <div className="dashboard-announcements">
          {announcementsResult.data.map((announcement) => (
            <article key={announcement.id}>
              <div className="announcement-date">
                {announcement.published_at
                  ? new Date(announcement.published_at).toLocaleDateString()
                  : ""}
              </div>
              <h3>{announcement.title}</h3>
              <p>{announcement.body}</p>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty">No updates right now. Check back later.</div>
      )}
    </section>
    <section className="panel dashboard-updates ludo-results-feed" aria-labelledby="ludo-results-title">
      <div className="dashboard-feed-heading">
        <h2 id="ludo-results-title">Ludo Royale results</h2>
        <span className="dashboard-feed-label">Shared victories</span>
      </div>
      {ludoResults.data?.length ? (
        <div className="ludo-results-list">
          {ludoResults.data.map((result) => (
            <article key={result.id}>
              <span aria-hidden="true">♛</span>
              <p><strong>{result.winner_username}</strong> beat {result.opponents} in Ludo Royale.</p>
              <time>{new Date(result.created_at).toLocaleDateString()}</time>
            </article>
          ))}
        </div>
      ) : <div className="empty">No shared Ludo victories yet. Win a table and choose to post it here.</div>}
    </section>
    <GameLibrary
      seasonActive={seasonResult.data !== null}
      smashStatus={smashRound.pollStatus}
    />
  </main>;
}
