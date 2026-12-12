"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { castVote } from "@/app/games/smash-or-pass/actions";
import type { SmashChoice } from "@/lib/smash";

export function VoteButtons({
  entryId,
  myVote,
  ownEntry,
}: {
  entryId: string;
  myVote: SmashChoice | null;
  ownEntry: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<SmashChoice | null>(null);
  const [error, setError] = useState("");

  async function vote(choice: SmashChoice) {
    if (busy || ownEntry) return;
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

  if (ownEntry) {
    return <p className="muted">Your entry — the Chamber judges it.</p>;
  }

  return (
    <div>
      <div className="smash-result-actions">
        <button
          aria-pressed={myVote === "smash"}
          className={`vote-smash vote-small${myVote === "smash" ? " smash-selected" : ""}`}
          disabled={busy !== null}
          onClick={() => void vote("smash")}
          type="button"
        >
          {busy === "smash" ? "…" : "Smash"}
        </button>
        <button
          aria-pressed={myVote === "pass"}
          className={`vote-pass vote-small${myVote === "pass" ? " pass-selected" : ""}`}
          disabled={busy !== null}
          onClick={() => void vote("pass")}
          type="button"
        >
          {busy === "pass" ? "…" : "Pass"}
        </button>
      </div>
      {error && <div className="smash-error" role="alert">{error}</div>}
    </div>
  );
}
