"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { addComment, deleteComment } from "@/app/games/smash-or-pass/actions";
import type { SmashComment } from "@/lib/smash";

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}

export function SmashComments({
  entryId,
  comments,
  currentUserId,
}: {
  entryId: string;
  comments: SmashComment[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [localComments, setLocalComments] = useState(comments);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setLocalComments(comments);
  }, [comments]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.namedItem("body") as HTMLInputElement;
    const body = input.value.trim();
    if (!body || busy) return;
    setBusy(true);
    setError("");
    try {
      const created = await addComment(entryId, body);
      setLocalComments((current) =>
        current.some((comment) => comment.id === created.id) ? current : [...current, created],
      );
      form.reset();
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(commentId: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await deleteComment(commentId);
      setLocalComments((current) => current.filter((comment) => comment.id !== commentId));
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="comment-list">
        {localComments.length ? (
          localComments.map((comment) => (
            <article className="comment" key={comment.id}>
              <div className="comment-head">
                <span className="comment-author">{comment.authorUsername}</span>
                <span className="comment-date">
                  {new Date(comment.created_at).toLocaleDateString()}
                </span>
              </div>
              <p className="comment-body">{comment.body}</p>
              {comment.author_id === currentUserId && (
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => void onDelete(comment.id)}
                  type="button"
                >
                  Delete
                </button>
              )}
            </article>
          ))
        ) : (
          <p className="muted">No whispers yet. Be the first to leave a comment.</p>
        )}
      </div>
      {error && <div className="smash-error" role="alert">{error}</div>}
      <form className="comment-form" onSubmit={onSubmit}>
        <input
          aria-label="Leave a comment"
          maxLength={500}
          name="body"
          placeholder="Leave a comment…"
          required
        />
        <button className="button-secondary" disabled={busy} type="submit">
          {busy ? "Posting…" : "Post"}
        </button>
      </form>
    </div>
  );
}
