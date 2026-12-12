import Link from "next/link";
import { MemberHeader } from "@/components/member-header";
import { PollCountdown } from "@/components/smash/poll-countdown";
import { loadMemberPage } from "@/lib/member";
import { compareSmashEntries, fetchSmashRound } from "@/lib/smash";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const { supabase, profile, isAdmin } = await loadMemberPage();
  const round = await fetchSmashRound(supabase);
  const ranked = [...round.entries]
    .filter((entry) => entry.is_visible)
    .sort(compareSmashEntries);
  const champions =
    round.pollStatus === "closed"
      ? ranked.filter((entry) => round.winnerIds.includes(entry.id))
      : ranked.filter((entry) => entry.id === round.leaderId);

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="leaderboard"
        avatarId={profile.avatar_id}
        eyebrow={`The Arena · ${round.season?.name ?? "Between seasons"}`}
        isAdmin={isAdmin}
        subtitle="Ranked by Smash votes. Entries tied for the most Smash votes share the final crown."
        title="Leaderboard"
        username={profile.username}
      />

      {round.season && (
        <PollCountdown
          closesAt={round.season.voting_closes_at}
          initialPhase={
            round.pollStatus === "closed"
              ? "closed"
              : round.pollStatus === "open"
                ? "open"
                : "scheduled"
          }
          opensAt={round.season.voting_opens_at}
          serverNow={round.serverNow}
          winnerCount={round.winnerIds.length}
        />
      )}

      {!round.season ? (
        <section className="panel centered">
          <h2>Between rounds</h2>
          <p className="muted">The leaderboard appears when the next season opens.</p>
        </section>
      ) : !ranked.length ? (
        <section className="panel centered">
          <h2>The arena is empty</h2>
          <p className="muted">The Council has not added any media this round.</p>
          <Link className="button" href="/games/smash-or-pass">Enter the arena</Link>
        </section>
      ) : (
        <>
          <p className="muted">
            {round.season.name} · ends {new Date(round.season.ends_at).toLocaleDateString()}
          </p>
          {champions.map((champion) => (
            <section
              className="champion-banner"
              aria-label={round.pollStatus === "closed" ? "Smash poll winner" : "Current Smash leader"}
              key={champion.id}
            >
              <div className="smash-thumb">
                {champion.media_type === "video" ? (
                  <video controls playsInline preload="metadata" src={champion.media_url}>
                    Your browser does not support video.
                  </video>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt="Current Smash or Pass champion" src={champion.media_url} />
                )}
              </div>
              <div>
                <div className="eyebrow">
                  ♛ {round.pollStatus === "closed"
                    ? champions.length === 1 ? "Winner" : "Joint winner"
                    : "Current leader"}
                </div>
                <h2 className="champion-title">{champion.caption || "The Chamber’s choice"}</h2>
                <p className="muted">
                  {champion.smashPercent}% smash · {champion.smashCount} smash ·{" "}
                  {champion.passCount} pass · {champion.totalVotes} verdicts
                </p>
                <Link className="button" href="/games/smash-or-pass">Judge the round</Link>
              </div>
            </section>
          ))}

          <section className="leaderboard-list" aria-label="Smash or Pass standings">
            {ranked.map((entry, index) => {
              const isChampion =
                round.pollStatus === "closed"
                  ? round.winnerIds.includes(entry.id)
                  : entry.id === round.leaderId;
              return (
                <article className={`leader-row${isChampion ? " champion" : ""}`} key={entry.id}>
                  <div className="leader-rank">{isChampion ? "♛" : index + 1}</div>
                  {entry.media_type === "video" ? (
                    <video
                      className="leader-thumb"
                      playsInline
                      preload="metadata"
                      src={entry.media_url}
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      alt={`Smash or Pass pick ${index + 1}`}
                      className="leader-thumb"
                      src={entry.media_url}
                    />
                  )}
                  <div>
                    <h3 className="leader-name">{entry.caption || `Chamber pick ${index + 1}`}</h3>
                    <div className="leader-sub">
                      {entry.totalVotes
                        ? `${entry.smashCount} smash · ${entry.passCount} pass`
                        : "Awaiting verdicts"}
                    </div>
                  </div>
                  <div>
                    <div className="leader-percent">
                      {entry.totalVotes ? `${entry.smashPercent}%` : "—"}
                    </div>
                    <div className="leader-counts">{entry.totalVotes} verdicts</div>
                  </div>
                </article>
              );
            })}
          </section>
        </>
      )}
    </main>
  );
}
