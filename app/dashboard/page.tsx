import { GameLibrary } from "@/components/game-library";
import { MemberHeader } from "@/components/member-header";
import { MemberDiscovery } from "@/components/social/member-discovery";
import { loadMemberPage } from "@/lib/member";
import { fetchSmashRound } from "@/lib/smash";

export default async function DashboardPage() {
  const { supabase, profile, user, isAdmin } = await loadMemberPage();
  const now = new Date().toISOString();
  const friendshipsResult = await supabase
    .from("friendships")
    .select("friend_id")
    .eq("user_id", user.id);
  if (friendshipsResult.error) throw new Error("Could not load your friends");
  const friendIds = (friendshipsResult.data ?? []).map((friendship) => friendship.friend_id);
  const feedMemberIds = [user.id, ...friendIds];

  const [
    smashRound,
    seasonResult,
    announcementsResult,
    ludoResults,
    speedResults,
    membersResult,
    requestsResult,
  ] = await Promise.all([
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
      .select("id,winner_id,winner_username,opponents,created_at")
      .in("winner_id", feedMemberIds)
      .order("created_at", { ascending: false })
      .limit(12),
    supabase
      .from("death_by_speed_result_posts")
      .select("id,user_id,username,season_name,score,created_at")
      .in("user_id", feedMemberIds)
      .order("created_at", { ascending: false })
      .limit(12),
    supabase
      .from("profiles")
      .select("id,username,avatar_id")
      .eq("status", "approved")
      .neq("id", user.id)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("friend_requests")
      .select("sender_id,recipient_id")
      .eq("status", "pending")
      .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`),
  ]);
  if (seasonResult.error) throw new Error("Could not load the current season");
  if (announcementsResult.error) throw new Error("Could not load announcements");
  if (ludoResults.error) throw new Error("Could not load your friends' shared victories");
  if (speedResults.error) throw new Error("Could not load shared Death by Speed results");
  if (membersResult.error) throw new Error("Could not load members");
  if (requestsResult.error) throw new Error("Could not load friend requests");

  const requests = requestsResult.data ?? [];
  const sentRequestIds = requests
    .filter((request) => request.sender_id === user.id)
    .map((request) => request.recipient_id);
  const receivedRequestIds = requests
    .filter((request) => request.recipient_id === user.id)
    .map((request) => request.sender_id);
  const sharedWins = [
    ...(ludoResults.data ?? []).map((result) => ({
      id: `ludo-${result.id}`,
      userId: result.winner_id,
      username: result.winner_username,
      description: `won against ${result.opponents} in Ludo Royale`,
      createdAt: result.created_at,
    })),
    ...(speedResults.data ?? []).map((result) => ({
      id: `speed-${result.id}`,
      userId: result.user_id,
      username: result.username,
      description: `shared a verified ${result.score.toLocaleString()} point score in Death by Speed · ${result.season_name}`,
      createdAt: result.created_at,
    })),
  ].sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()).slice(0, 12);

  return (
    <main className="dashboard game-texture">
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
          <h2 id="dashboard-updates-title">OmoPlay News</h2>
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
          <div className="empty">No community announcements right now.</div>
        )}
      </section>
      <section className="panel dashboard-updates" id="find-members-title" aria-labelledby="find-members-heading">
        <div className="dashboard-feed-heading">
          <h2 id="find-members-heading">Find members</h2>
          <span className="dashboard-feed-label">Search and grow your circle</span>
        </div>
        <MemberDiscovery
          friendIds={friendIds}
          members={membersResult.data ?? []}
          receivedRequestIds={receivedRequestIds}
          sentRequestIds={sentRequestIds}
          userId={user.id}
        />
      </section>
      <section className="panel dashboard-updates ludo-results-feed" aria-labelledby="ludo-results-title">
        <div className="dashboard-feed-heading">
          <h2 id="ludo-results-title">Friends' victories</h2>
          <span className="dashboard-feed-label">Shared to your news feed</span>
        </div>
        {sharedWins.length ? (
          <div className="ludo-results-list">
            {sharedWins.map((result) => (
              <article key={result.id}>
                <span aria-hidden="true">♛</span>
                <p>
                  <strong>{result.userId === user.id ? "You" : result.username}</strong>
                  {" "}{result.description}.
                </p>
                <time>{new Date(result.createdAt).toLocaleDateString()}</time>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty">Share a Ludo victory or verified Death by Speed score to see it here.</div>
        )}
      </section>
      <GameLibrary
        seasonActive={seasonResult.data !== null}
        smashStatus={smashRound.pollStatus}
      />
    </main>
  );
}
