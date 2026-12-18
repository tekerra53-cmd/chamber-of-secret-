"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { ProfileAvatar } from "@/components/profile-avatar";
import { sendFriendRequest } from "@/app/messages/actions";
import { createClient } from "@/lib/supabase/client";

export type DiscoverableMember = {
  id: string;
  username: string;
  avatar_id: string;
};

export function MemberDiscovery({
  members: initialMembers,
  userId,
  friendIds,
  sentRequestIds,
  receivedRequestIds,
}: {
  members: DiscoverableMember[];
  userId: string;
  friendIds: string[];
  sentRequestIds: string[];
  receivedRequestIds: string[];
}) {
  const router = useRouter();
  const [busyMember, setBusyMember] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [members, setMembers] = useState(initialMembers);
  const [searching, setSearching] = useState(false);

  async function searchMembers(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = query.trim();
    if (!term) {
      setMembers(initialMembers);
      setError("");
      return;
    }
    setSearching(true);
    setError("");
    try {
      const { data, error: searchError } = await createClient()
        .from("profiles")
        .select("id,username,avatar_id")
        .eq("status", "approved")
        .ilike("username", `%${term}%`)
        .neq("id", userId)
        .order("username")
        .limit(20);
      if (searchError) {
        setError("Could not search members. Please try again.");
      } else {
        setMembers(data ?? []);
      }
    } catch {
      setError("Could not search members. Please try again.");
    } finally {
      setSearching(false);
    }
  }

  function relationship(memberId: string): "friend" | "sent" | "received" | "none" {
    if (friendIds.includes(memberId)) return "friend";
    if (sentRequestIds.includes(memberId)) return "sent";
    if (receivedRequestIds.includes(memberId)) return "received";
    return "none";
  }

  async function addFriend(memberId: string) {
    setBusyMember(memberId);
    setError("");
    try {
      await sendFriendRequest(memberId);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not send friend request.");
    }
    setBusyMember(null);
  }

  return (
    <>
      {error && <p className="form-error" role="alert">{error}</p>}
      <form className="member-search-form" onSubmit={(event) => void searchMembers(event)}>
        <label className="sr-only" htmlFor="member-search">Search members by username</label>
        <input
          autoComplete="off"
          id="member-search"
          maxLength={24}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search usernames..."
          value={query}
        />
        <button className="button-secondary" disabled={searching} type="submit">
          {searching ? "Searching..." : "Search"}
        </button>
      </form>
      {!members.length && <p className="empty">No members found. Try another username.</p>}
      <div className="member-discovery">
        {members.map((member) => (
          <article key={member.id}>
            <ProfileAvatar avatarId={member.avatar_id} decorative />
            <strong>{member.username}</strong>
            {relationship(member.id) === "friend" ? (
              <Link className="button-secondary" href={`/messages?friend=${member.id}`}>Message</Link>
            ) : relationship(member.id) === "sent" ? (
              <button className="button-secondary" disabled type="button">Request pending</button>
            ) : relationship(member.id) === "received" ? (
              <Link className="button-secondary" href="/messages">Respond to request</Link>
            ) : (
              <button
                className="button-secondary"
                disabled={busyMember === member.id}
                onClick={() => void addFriend(member.id)}
                type="button"
              >
                {busyMember === member.id ? "Sending..." : "Add friend"}
              </button>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
