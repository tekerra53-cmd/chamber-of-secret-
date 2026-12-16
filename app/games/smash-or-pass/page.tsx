import Link from "next/link";
import { MemberHeader } from "@/components/member-header";
import { PollCountdown } from "@/components/smash/poll-countdown";
import { VoteButtons } from "@/components/smash/vote-buttons";
import { loadMemberPage } from "@/lib/member";
import {
  compareSmashEntries,
  fetchSmashRound,
  type SmashEntry,
  type SmashFeedback,
} from "@/lib/smash";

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

function FeedbackFeed({ feedback }: { feedback: SmashFeedback[] }) {
  if (!feedback.length) return null;

  return (
    <section className="smash-feedback-feed" aria-label="Anonymous voter feedback">
      <h3>Anonymous feedback</h3>
      {feedback.map((item, index) => (
        <article className="smash-feedback-item" key={`${index}-${item.choice}`}>
          <span className={`smash-feedback-choice ${item.choice}`}>{item.choice}</span>
          <p>{item.text}</p>
        </article>
      ))}
      <p className="smash-feedback-footnote">Showing the latest 10 notes. Names are never shown.</p>
    </section>
  );
}

export default async function SmashOrPassPage() {
  const { supabase, profile, isAdmin } = await loadMemberPage();
  const round = await fetchSmashRound(supabase);
  const activeRound = round.pollStatus === "closed" ? null : round.round;
  const entries = activeRound
    ? [...round.entries].filter((entry) => entry.is_visible).sort(compareSmashEntries)
    : [];

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="games"
        avatarId={profile.avatar_id}
        eyebrow={`The Arena · ${activeRound?.name ?? "Between rounds"}`}
        isAdmin={isAdmin}
        subtitle={
          activeRound
            ? "Vote Smash or Pass on as many contestants as you like. You get one active vote per contestant and can change it until the poll closes."
            : "The arena is between rounds. Visit the hall of fame to see past results."
        }
        title="Smash or Pass"
        username={profile.username}
      />

      {activeRound ? (
        <section className="smash-round-bar">
          <div>
            <span className="eyebrow">Current round</span>
            <p>{activeRound.name} · voting closes {new Date(activeRound.voting_closes_at).toLocaleDateString()}</p>
          </div>
          <PollCountdown
            closesAt={activeRound.voting_closes_at}
            initialPhase={
              round.pollStatus === "closed"
                ? "closed"
                : round.pollStatus === "open"
                  ? "open"
                  : "scheduled"
            }
            opensAt={activeRound.voting_opens_at}
            serverNow={round.serverNow}
            winnerCount={round.winnerIds.length}
          />
          <div className="smash-round-actions">
            <Link className="button-secondary" href="/leaderboard">View leaderboard</Link>
            <Link className="button-secondary" href="/games/smash-or-pass/history">Hall of fame</Link>
            <Link className="button-secondary" href="/games/smash-or-pass/lounge">Join the live lounge</Link>
            {isAdmin && (
              <Link className="button-secondary" href="/admin?tab=smash">Manage featured media</Link>
            )}
          </div>
        </section>
      ) : (
        <section className="panel centered">
          <h2>{round.round ? "This round has ended" : "Between rounds"}</h2>
          <p className="muted">
            {round.round
              ? `${round.round.name} has ended. Its results are preserved in this game's hall of fame.`
              : "The arena opens when the next Smash or Pass round begins."}
          </p>
          <div className="smash-round-actions">
            {round.round && (
              <Link className="button" href={`/leaderboard?round=${round.round.id}`}>
                View final leaderboard
              </Link>
            )}
            <Link className="button-secondary" href="/games/smash-or-pass/history">
              Smash or Pass hall of fame
            </Link>
            <Link className="button" href="/games/smash-or-pass/lounge">Open the live lounge</Link>
            {isAdmin && <Link className="button-secondary" href="/admin?tab=smash">Set up next round</Link>}
          </div>
        </section>
      )}

      {activeRound && (
        <section className="smash-voting-section">
          <div className="smash-voting-heading">
            <div>
              <div className="eyebrow">The Chamber’s gallery</div>
              <h2>
                {round.pollStatus === "closed"
                  ? "Final results"
                  : round.pollStatus === "scheduled"
                    ? "The poll is coming"
                    : "Choose your verdict"}
              </h2>
              <p className="muted">
                {round.pollStatus === "closed"
                  ? "The poll is closed. Winners are based on the most Smash votes."
                  : "Each card is a separate contestant, so you can Smash some and Pass others. You can vote only once per contestant."}
              </p>
            </div>
            <span className="admin-count">{entries.length} featured {entries.length === 1 ? "card" : "cards"}</span>
          </div>

          {entries.length ? (
            <div className="smash-voting-grid">
              {entries.map((entry, index) => {
                const isChampion =
                  round.pollStatus === "closed"
                    ? round.winnerIds.includes(entry.id)
                    : entry.id === round.leaderId;
                return (
                  <article
                    className={`smash-vote-card${isChampion ? " champion" : ""}`}
                    key={entry.id}
                  >
                    <div className="smash-vote-image">
                      <Media entry={entry} />
                      <span className="smash-vote-index">CHAMBER PICK {index + 1}</span>
                      {isChampion && (
                        <span className="smash-chip chip-champion">
                          ♛ {round.pollStatus === "closed" ? "Winner" : "Leading"}
                        </span>
                      )}
                    </div>
                    <div className="smash-vote-body">
                      {entry.caption ? (
                        <p className="smash-caption">{entry.caption}</p>
                      ) : (
                        <h3 className="smash-vote-title">The Chamber’s choice</h3>
                      )}
                      <Stats entry={entry} isChampion={isChampion} />
                      {round.pollStatus === "open" && (
                        <VoteButtons
                          entryId={entry.id}
                          myFeedback={entry.myFeedback}
                          myVote={entry.myVote}
                        />
                      )}
                      <FeedbackFeed feedback={entry.feedback} />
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
