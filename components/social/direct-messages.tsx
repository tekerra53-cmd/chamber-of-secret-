"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { respondToFriendRequest, sendEncryptedMessage } from "@/app/messages/actions";
import { ProfileAvatar } from "@/components/profile-avatar";
import { decryptDirectMessage, encryptDirectMessage, loadOrCreateE2EIdentity, parsePublicKey, publicKeyFingerprint, type LocalE2EIdentity } from "@/lib/social-crypto";
import { createClient } from "@/lib/supabase/client";

type Friend = {
  id: string;
  username: string;
  avatar_id: string;
  public_key: string | null;
};

type IncomingRequest = {
  id: string;
  sender_id: string;
  username: string;
  avatar_id: string;
};

type DecryptedMessage = {
  id: string;
  sender_id: string;
  body: string | null;
  created_at: string;
};

export function DirectMessages({
  currentUserId,
  friends,
  incomingRequests,
  initialFriendId,
}: {
  currentUserId: string;
  friends: Friend[];
  incomingRequests: IncomingRequest[];
  initialFriendId?: string;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [selectedFriendId, setSelectedFriendId] = useState(
    friends.some((friend) => friend.id === initialFriendId)
      ? initialFriendId ?? ""
      : friends[0]?.id ?? "",
  );
  const [identity, setIdentity] = useState<LocalE2EIdentity | null>(null);
  const [identityError, setIdentityError] = useState("");
  const [peerFingerprint, setPeerFingerprint] = useState("");
  const [messages, setMessages] = useState<DecryptedMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [messageError, setMessageError] = useState("");
  const [busy, setBusy] = useState(false);
  const [requestBusy, setRequestBusy] = useState<string | null>(null);
  const [requestError, setRequestError] = useState("");

  const selectedFriend = friends.find((friend) => friend.id === selectedFriendId) ?? null;

  useEffect(() => {
    if (!selectedFriendId && friends.length) setSelectedFriendId(friends[0].id);
  }, [friends, selectedFriendId]);

  useEffect(() => {
    setDraft("");
    setMessageError("");
  }, [selectedFriendId]);

  useEffect(() => {
    let cancelled = false;
    setPeerFingerprint("");
    if (!selectedFriend?.public_key) return () => { cancelled = true; };
    try {
      void publicKeyFingerprint(parsePublicKey(selectedFriend.public_key))
        .then((fingerprint) => {
          if (!cancelled) setPeerFingerprint(fingerprint);
        })
        .catch(() => {
          if (!cancelled) setMessageError("Could not verify this member's encryption key.");
        });
    } catch {
      setMessageError("This member's encryption key is invalid.");
    }
    return () => { cancelled = true; };
  }, [selectedFriend]);

  useEffect(() => {
    let cancelled = false;
    async function initializeEncryption() {
      try {
        const { data: existing, error: keyError } = await supabase
          .from("member_public_keys")
          .select("public_key")
          .eq("user_id", currentUserId)
          .maybeSingle();
        if (keyError) throw new Error("Could not load your encryption key.");
        const localIdentity = await loadOrCreateE2EIdentity(currentUserId, existing?.public_key ?? null);
        if (!existing) {
          const { error: saveError } = await supabase.from("member_public_keys").upsert(
            { user_id: currentUserId, public_key: localIdentity.publicKeyJson },
            { onConflict: "user_id" },
          );
          if (saveError) throw new Error("Could not register your public encryption key.");
        }
        if (!cancelled) setIdentity(localIdentity);
      } catch (error) {
        if (!cancelled) {
          setIdentityError(error instanceof Error ? error.message : "Could not initialize encrypted messaging.");
        }
      }
    }
    void initializeEncryption();
    return () => { cancelled = true; };
  }, [currentUserId, supabase]);

  const loadMessages = useCallback(async () => {
    if (!selectedFriend || !identity || !selectedFriend.public_key) {
      setMessages([]);
      setMessageError("");
      return;
    }
    try {
      const { data, error } = await supabase
        .from("direct_messages")
        .select("id,sender_id,recipient_id,ciphertext,iv,created_at")
        .or(
          `and(sender_id.eq.${currentUserId},recipient_id.eq.${selectedFriend.id}),and(sender_id.eq.${selectedFriend.id},recipient_id.eq.${currentUserId})`,
        )
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw new Error("Could not load this conversation.");

      const peerPublicKey = parsePublicKey(selectedFriend.public_key);
      const decrypted = await Promise.all((data ?? []).map(async (message) => {
        try {
          const body = await decryptDirectMessage(
            message.ciphertext,
            message.iv,
            identity,
            peerPublicKey,
          );
          return { id: message.id, sender_id: message.sender_id, body, created_at: message.created_at };
        } catch {
          return { id: message.id, sender_id: message.sender_id, body: null, created_at: message.created_at };
        }
      }));
      setMessages(decrypted.reverse());
      setMessageError("");
    } catch (error) {
      setMessageError(error instanceof Error ? error.message : "Could not load this conversation.");
    }
  }, [currentUserId, identity, selectedFriend, supabase]);

  useEffect(() => {
    void loadMessages();
    const timer = window.setInterval(() => void loadMessages(), 5000);
    return () => window.clearInterval(timer);
  }, [loadMessages]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFriend || !identity || !selectedFriend.public_key || !draft.trim()) return;
    if (draft.trim().length > 2000) {
      setMessageError("Messages can be up to 2,000 characters.");
      return;
    }
    setBusy(true);
    setMessageError("");
    try {
      const encrypted = await encryptDirectMessage(
        draft.trim(),
        identity,
        parsePublicKey(selectedFriend.public_key),
      );
      await sendEncryptedMessage({
        recipientId: selectedFriend.id,
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
      });
      setDraft("");
      await loadMessages();
    } catch (error) {
      setMessageError(error instanceof Error ? error.message : "Could not send this message.");
    } finally {
      setBusy(false);
    }
  }

  async function respondToRequest(requestId: string, accept: boolean) {
    setRequestBusy(requestId);
    setRequestError("");
    try {
      await respondToFriendRequest(requestId, accept);
      router.refresh();
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Could not update friend request.");
    }
    setRequestBusy(null);
  }

  return (
    <div className="social-messages">
      {incomingRequests.length > 0 && (
        <section className="social-requests" aria-labelledby="friend-requests-title">
          <div className="dashboard-feed-heading">
            <h2 id="friend-requests-title">Friend requests</h2>
            <span className="dashboard-feed-label">{incomingRequests.length} waiting</span>
          </div>
          {requestError && <p className="form-error" role="alert">{requestError}</p>}
          <div className="social-request-list">
            {incomingRequests.map((request) => (
              <article key={request.id}>
                <ProfileAvatar avatarId={request.avatar_id} decorative />
                <strong>{request.username}</strong>
                <button
                  className="button"
                  disabled={requestBusy === request.id}
                  onClick={() => void respondToRequest(request.id, true)}
                  type="button"
                >
                  Accept
                </button>
                <button
                  className="button-secondary"
                  disabled={requestBusy === request.id}
                  onClick={() => void respondToRequest(request.id, false)}
                  type="button"
                >
                  Decline
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      {identityError && <p className="form-error" role="alert">{identityError}</p>}
      <p className="social-encryption-note">
        Messages are encrypted on this device before they are saved. Your private key stays in this browser and cannot be recovered on another device or after browser storage is cleared.
      </p>

      <div className="social-chat-layout">
        <aside className="social-friend-list" aria-label="Friends">
          <div className="social-chat-list-heading">
            <h2>Your friends</h2>
            <Link href="/dashboard#find-members-title">Find people</Link>
          </div>
          {friends.length ? friends.map((friend) => (
            <button
              aria-current={selectedFriendId === friend.id ? "true" : undefined}
              className={`social-friend-item${selectedFriendId === friend.id ? " active" : ""}`}
              key={friend.id}
              onClick={() => setSelectedFriendId(friend.id)}
              type="button"
            >
              <ProfileAvatar avatarId={friend.avatar_id} decorative />
              <span>{friend.username}</span>
            </button>
          )) : <p className="muted">Add a friend to start a private conversation.</p>}
        </aside>

        <section className="social-conversation" aria-label="Encrypted conversation">
          {selectedFriend ? (
            <>
              <header className="social-conversation-header">
                <ProfileAvatar avatarId={selectedFriend.avatar_id} decorative />
                <div className="social-conversation-title">
                  <h2>{selectedFriend.username}</h2>
                  <span>End-to-end encrypted</span>
                  {peerFingerprint && (
                    <details className="social-key-check">
                      <summary>Compare safety number</summary>
                      <code>{peerFingerprint}</code>
                      <small>Compare this code with {selectedFriend.username} out of band to detect a changed or replaced key.</small>
                    </details>
                  )}
                </div>
              </header>
              {!selectedFriend.public_key ? (
                <p className="empty">Encrypted chat will be ready when {selectedFriend.username} opens Messages for the first time.</p>
              ) : (
                <>
                  <div className="social-message-list" aria-live="polite">
                    {messages.length ? messages.map((message) => (
                      <article
                        className={`social-message${message.sender_id === currentUserId ? " own" : ""}`}
                        key={message.id}
                      >
                        <p>{message.body ?? "Unable to decrypt this message on this device."}</p>
                        <time>{new Date(message.created_at).toLocaleString()}</time>
                      </article>
                    )) : <p className="empty">No messages yet. Send a hello to begin.</p>}
                  </div>
                  {messageError && <p className="form-error" role="alert">{messageError}</p>}
                  <form className="social-message-form" onSubmit={(event) => void sendMessage(event)}>
                    <label className="sr-only" htmlFor="direct-message">Message {selectedFriend.username}</label>
                    <textarea
                      id="direct-message"
                      maxLength={2000}
                      onChange={(event) => setDraft(event.target.value)}
                      placeholder="Write an encrypted message..."
                      value={draft}
                    />
                    <button className="button" disabled={busy || !identity || !draft.trim()} type="submit">
                      {busy ? "Encrypting..." : "Send"}
                    </button>
                  </form>
                </>
              )}
            </>
          ) : (
            <div className="social-no-conversation">
              <h2>Make your first connection</h2>
              <p>Find members, add a friend, and message each other privately.</p>
              <Link className="button" href="/dashboard#find-members-title">Find members</Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
