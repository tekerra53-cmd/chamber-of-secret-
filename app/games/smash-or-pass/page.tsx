import Link from "next/link";
import { MemberHeader } from "@/components/member-header";
import { SmashDeck } from "@/components/smash/deck";
import { SmashComments } from "@/components/smash/comments";
import { SmashEntryForm } from "@/components/smash/entry-form";
import { VoteButtons } from "@/components/smash/vote-buttons";
import { loadMemberPage } from "@/lib/member";
import { compareSmashEntries, fetchSmashRound, type SmashEntry } from "@/lib/smash";
import { withdrawEntry } from "./actions";

export const dynamic = "force-dynamic";

function Media({ entry, className }: { entry: SmashEntry; className?: string }) {
  if (entry.media_type === "video") {
    return (
      <video className={className} controls playsInline preload="metadata" src={entry.media_url}>
        Your browser does not support video.
      </video>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={`Entry from ${entry.username}`}
      className={className}
      src={entry.media_url}
    />
  );
}

function Stats({ entry, isChampion }: { entry: SmashEntry; isChampion: boolean }) {
  if (!entry.totalVotes) return <p className="muted">No verdicts yet.</p>;
  return (
    <div className="smash-stats">
      <div className="smash-stat-line">
        <span>
          <strong className={isChampion ? "champion" : ""}>{entry.smashPercent}% smash</strong>
        </span>
        <span>
          {entry.smashCount} smash · {entry.passCount} pass
        </span>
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
  const myEntry = round.entries.find((entry) => entry.user_id === user.id) ?? null;
  const results = [...round.entries].filter((entry) => entry.is_visible).sort(compareSmashEntries);

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="game"
        eyebrow={`The Arena · ${round.season?.name ?? "Between seasons"}`}
        isAdmin={isAdmin}
        subtitle="Every soul is judged by the Chamber. Smash or pass — then read the whispers."
        title="Smash or Pass"
        username={profile.username}
      />

      {!round.season ? (
        <section className="panel centered">
          <h2>Between rounds</h2>
          <p className="muted">
            Smash or Pass opens with the next season. The Chamber is preparing the arena.
          </p>
        </section>
      ) : (
        <>
          <p className="muted">
            {round.season.name} · {new Date(round.season.starts_at).toLocaleDateString()} –{" "}
            {new Date(round.season.ends_at).toLocaleDateString()}
          </p>

          <SmashDeck currentUserId={user.id} entries={round.entries} leaderId={round.leaderId} />

          <section className="panel">
            <div className="admin-section-heading">
              <div>
                <h2 className="game-section-title">Your entry</h2>
                <p className="muted">
                  One entry per season. Re-entering replaces the photo or video the Chamber sees.
                </p>
              </div>
              <Link className="button-secondary" href="/leaderboard">Leaderboard</Link>
            </div>
            {myEntry ? (
              <div className="smash-entry-meta">
                <div className="smash-thumb">
                  <Media entry={myEntry} />
                </div>
                <div>
                  <p className="smash-caption">{myEntry.caption || "No caption."}</p>
                  <Stats entry={myEntry} isChampion={myEntry.id === round.leaderId} />
                  {myEntry.is_visible ? (
                    <p className="muted">Open for judging by {profile.username}’s fellow members.</p>
                  ) : (
                    <p className="muted">Hidden by the Council — it is not open for judging.</p>
                  )}
                  <form action={withdrawEntry.bind(null, myEntry.id)}>
                    <button className="button-secondary">Withdraw entry</button>
                  </form>
                </div>
              </div>
            ) : (
              <SmashEntryForm seasonId={round.season.id} userId={user.id} />
            )}
          </section>

          <section className="panel">
            <div className="admin-section-heading">
              <div>
                <h2 className="game-section-title">Verdicts so far</h2>
                <p className="muted">Change any verdict you have already given. The crown moves with the Chamber.</p>
              </div>
              <span className="admin-count">{results.length} participants</span>
            </div>
            {results.length ? (
              <div className="smash-grid">
                {results.map((entry) => {
                  const isChampion = entry.id === round.leaderId;
                  const ownEntry = entry.user_id === user.id;
                  return (
                    <article
                      className={`smash-result-card${isChampion ? " champion" : ""}`}
                      key={entry.id}
                    >
                      <div className="smash-thumb">
                        <Media entry={entry} />
                      </div>
                      <div className="smash-result-body">
                        <div className="smash-result-head">
                          <h3 className="smash-result-name">{entry.username}</h3>
                          {isChampion ? (
                            <span className="smash-chip chip-champion">♛ Champion</span>
                          ) : entry.myVote === "smash" ? (
                            <span className="smash-chip chip-smash">You: Smash</span>
                          ) : entry.myVote === "pass" ? (
                            <span className="smash-chip">You: Pass</span>
                          ) : ownEntry ? (
                            <span className="smash-chip">Your entry</span>
                          ) : null}
                        </div>
                        {entry.caption && <p className="smash-caption">{entry.caption}</p>}
                        <Stats entry={entry} isChampion={isChampion} />
                        <VoteButtons entryId={entry.id} myVote={entry.myVote} ownEntry={ownEntry} />
                        <SmashComments
                          comments={entry.comments}
                          currentUserId={user.id}
                          entryId={entry.id}
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty">No participants have entered this round yet.</div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
