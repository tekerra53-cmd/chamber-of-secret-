"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { castVote } from "@/app/games/smash-or-pass/actions";
import { SmashComments } from "@/components/smash/comments";
import type { SmashChoice, SmashEntry } from "@/lib/smash";

export function SmashDeck({
  entries,
  currentUserId,
  leaderId,
}: {
  entries: SmashEntry[];
  currentUserId: string;
  leaderId: string | null;
}) {
  const router = useRouter();
  const [votedLocally, setVotedLocally] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const votable = entries.filter((entry) => entry.is_visible && entry.user_id !== currentUserId);
  const queue = votable.filter((entry) => !entry.myVote && !votedLocally.has(entry.id));
  const current = queue[0] ?? null;
  const judged = votable.length - queue.length;

  async function vote(choice: SmashChoice) {
    if (!current || busy) return;
    const entryId = current.id;
    setBusy(true);
    setError("");
    setVotedLocally((previous) => new Set(previous).add(entryId));
    try {
      await castVote(entryId, choice);
      router.refresh();
    } catch (caught) {
      setVotedLocally((previous) => {
        const next = new Set(previous);
        next.delete(entryId);
        return next;
      });
      setError(caught instanceof Error ? caught.message : "Could not record your vote");
    } finally {
      setBusy(false);
    }
  }

  if (!votable.length) {
    return (
      <section className="panel centered">
        <div className="eyebrow">The Arena</div>
        <h2>Smash or Pass</h2>
        <p className="muted">
          No other participants have entered this round yet. Enter your own photo or video below —
          the verdicts begin when the Chamber arrives.
        </p>
      </section>
    );
  }

  if (!current) {
    return (
      <section className="panel centered">
        <div className="eyebrow">The verdict is in</div>
        <h2>You have judged every participant</h2>
        <p className="muted">
          {judged} of {votable.length} entries judged. The leaderboard carries the current standings.
        </p>
        <Link className="button" href="/leaderboard">See the leaderboard</Link>
      </section>
    );
  }

  const isChampion = current.id === leaderId;

  return (
    <div className="smash-deck">
      <article className="smash-card" key={current.id}>
        <div className="smash-media">
          {current.media_type === "video" ? (
            <video controls playsInline preload="metadata" src={current.media_url}>
              Your browser does not support video.
            </video>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img alt={`Entry from ${current.username}`} src={current.media_url} />
          )}
        </div>
        <div className="smash-card-body">
          <div className="smash-result-head">
            <h2 className="smash-name">{current.username}</h2>
            {isChampion && <span className="smash-chip chip-champion">♛ Leading</span>}
          </div>
          {current.caption && <p className="smash-caption">{current.caption}</p>}
          {current.totalVotes ? (
            <div className="smash-stats">
              <div className="smash-stat-line">
                <span>
                  <strong className={isChampion ? "champion" : ""}>{current.smashPercent}% smash</strong>
                </span>
                <span>{current.smashCount} smash · {current.passCount} pass</span>
              </div>
              <div className="smash-bar" aria-hidden="true">
                <div
                  className={`smash-bar-fill${isChampion ? " champion" : ""}`}
                  style={{ width: `${current.smashPercent}%` }}
                />
              </div>
            </div>
          ) : (
            <p className="muted">No votes yet — yours will be the first verdict.</p>
          )}
          <div className="smash-actions">
            <button
              className="vote-pass"
              disabled={busy}
              onClick={() => void vote("pass")}
              type="button"
            >
              Pass
            </button>
            <button
              className="vote-smash"
              disabled={busy}
              onClick={() => void vote("smash")}
              type="button"
            >
              {busy ? "Judging…" : "Smash"}
            </button>
          </div>
          {error && (
            <div className="smash-error" role="alert">
              {error}
            </div>
          )}
          <SmashComments
            comments={current.comments}
            currentUserId={currentUserId}
            entryId={current.id}
          />
        </div>
      </article>
      <p className="smash-progress">
        {judged} of {votable.length} judged · {queue.length} remaining
      </p>
    </div>
  );
}
