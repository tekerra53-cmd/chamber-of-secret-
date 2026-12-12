"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { castVote } from "@/app/games/smash-or-pass/actions";
import type { SmashChoice } from "@/lib/smash";

export function VoteButtons({
  entryId,
  myVote,
}: {
  entryId: string;
  myVote: SmashChoice | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<SmashChoice | null>(null);
  const [error, setError] = useState("");

  async function vote(choice: SmashChoice) {
    if (busy) return;
    setBusy(choice);
    setError("");
    try {
      await castVote(entryId, choice);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not record your vote");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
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
        {myVote ? `Your verdict: ${myVote}. You can change it anytime.` : "Choose one verdict for this card."}
      </p>
      {error && <div className="smash-error" role="alert">{error}</div>}
    </div>
  );
}
