import Link from "next/link";
import { MemberHeader } from "@/components/member-header";
import { VoteButtons } from "@/components/smash/vote-buttons";
import { loadMemberPage } from "@/lib/member";
import { compareSmashEntries, fetchSmashRound, type SmashEntry } from "@/lib/smash";

export const dynamic = "force-dynamic";

function Media({ entry }: { entry: SmashEntry }) {
  if (entry.media_type === "video") {
    return (
      <video
        className="smash-vote-media"
        controls
        playsInline
        preload="metadata"
        src={entry.media_url}
      >
        Your browser does not support video.
      </video>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt="Photo selected by the Chamber"
      className="smash-vote-media"
      src={entry.media_url}
    />
  );
}

function Stats({ entry, isChampion }: { entry: SmashEntry; isChampion: boolean }) {
  if (!entry.totalVotes) return <p className="muted">No verdicts yet. Be the first to vote.</p>;
  return (
    <div className="smash-stats">
      <div className="smash-stat-line">
        <strong className={isChampion ? "champion" : ""}>{entry.smashPercent}% smash</strong>
        <span>{entry.smashCount} smash · {entry.passCount} pass</span>
      </div>
      <div className="smash-bar" aria-hidden="true">
        <div
          className={`smash-bar-fill${isChampion ? " champion" : ""}`}
          style={{ width: `${entry.smashPercent}%` }}
        />
      </div>
    </div>
  );
}

export default async function SmashOrPassPage() {
  const { supabase, user, profile, isAdmin } = await loadMemberPage();
  const round = await fetchSmashRound(supabase, user.id);
  const entries = [...round.entries]
    .filter((entry) => entry.is_visible)
    .sort(compareSmashEntries);

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="game"
        avatarId={profile.avatar_id}
        eyebrow={`The Arena · ${round.season?.name ?? "Between seasons"}`}
        isAdmin={isAdmin}
        subtitle="Browse the Chamber’s featured photos and videos. Cast one verdict on each card."
        title="Smash or Pass"
        username={profile.username}
      />

      {round.season ? (
        <section className="smash-round-bar">
          <div>
            <span className="eyebrow">Current round</span>
            <p>{round.season.name} · ends {new Date(round.season.ends_at).toLocaleDateString()}</p>
          </div>
          <div className="smash-round-actions">
            <Link className="button-secondary" href="/leaderboard">View leaderboard</Link>
            {isAdmin && (
              <Link className="button-secondary" href="/admin?tab=smash">Manage featured media</Link>
            )}
          </div>
        </section>
      ) : (
        <section className="panel centered">
          <h2>Between rounds</h2>
          <p className="muted">The arena opens when the next season begins.</p>
          {isAdmin && <Link className="button-secondary" href="/admin?tab=teams">Manage seasons</Link>}
        </section>
      )}

      {round.season && (
        <section className="smash-voting-section">
          <div className="smash-voting-heading">
            <div>
              <div className="eyebrow">The Chamber’s gallery</div>
              <h2>Choose your verdict</h2>
              <p className="muted">Each card features an image or video curated by the Council.</p>
            </div>
            <span className="admin-count">{entries.length} featured {entries.length === 1 ? "card" : "cards"}</span>
          </div>

          {entries.length ? (
            <div className="smash-voting-grid">
              {entries.map((entry, index) => {
                const isChampion = entry.id === round.leaderId;
                return (
                  <article
                    className={`smash-vote-card${isChampion ? " champion" : ""}`}
                    key={entry.id}
                  >
                    <div className="smash-vote-image">
                      <Media entry={entry} />
                      <span className="smash-vote-index">CHAMBER PICK {index + 1}</span>
                      {isChampion && <span className="smash-chip chip-champion">♛ Leading</span>}
                    </div>
                    <div className="smash-vote-body">
                      {entry.caption ? (
                        <p className="smash-caption">{entry.caption}</p>
                      ) : (
                        <h3 className="smash-vote-title">The Chamber’s choice</h3>
                      )}
                      <Stats entry={entry} isChampion={isChampion} />
                      <VoteButtons entryId={entry.id} myVote={entry.myVote} />
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="panel centered">
              <h2>The gallery is being prepared</h2>
              <p className="muted">
                The Council will add featured photos and videos here. Come back soon.
              </p>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
