"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { castVote } from "@/app/games/smash-or-pass/actions";
import type { SmashChoice } from "@/lib/smash";

export function VoteButtons({
  entryId,
  myVote,
  myFeedback,
}: {
  entryId: string;
  myVote: SmashChoice | null;
  myFeedback: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<SmashChoice | null>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState(myFeedback);

  useEffect(() => {
    setFeedback(myFeedback);
  }, [myFeedback]);

  async function vote(choice: SmashChoice) {
    if (busy) return;
    setBusy(choice);
    setError("");
    try {
      await castVote(entryId, choice, feedback);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not record your vote");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <label className="smash-feedback-label" htmlFor={`smash-feedback-${entryId}`}>
        Optional anonymous feedback
      </label>
      <textarea
        className="smash-feedback-input"
        id={`smash-feedback-${entryId}`}
        maxLength={300}
        onChange={(event) => setFeedback(event.currentTarget.value)}
        placeholder="Add a thought to the feed (300 characters max)"
        value={feedback}
      />
      <p className="smash-feedback-hint">
        Your text is public, but your username is not shown. You can edit it with your vote.
      </p>
      <div className="smash-actions">
        <button
          aria-pressed={myVote === "smash"}
          className={`vote-smash${myVote === "smash" ? " smash-selected" : ""}`}
          disabled={busy !== null}
          onClick={() => void vote("smash")}
          type="button"
        >
          {busy === "smash" ? "…" : "Smash"}
        </button>
        <button
          aria-pressed={myVote === "pass"}
          className={`vote-pass${myVote === "pass" ? " pass-selected" : ""}`}
          disabled={busy !== null}
          onClick={() => void vote("pass")}
          type="button"
        >
          {busy === "pass" ? "…" : "Pass"}
        </button>
      </div>
      <p className="smash-verdict-status" aria-live="polite">
        {myVote
          ? `One active vote: ${myVote}. Choose either button to change it before the poll closes.`
          : "Cast one vote for this card; you can change it before the poll closes."}
      </p>
      {error && <div className="smash-error" role="alert">{error}</div>}
    </div>
  );
}
