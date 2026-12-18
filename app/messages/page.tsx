import { MemberHeader } from "@/components/member-header";
import { DirectMessages } from "@/components/social/direct-messages";
import { loadMemberPage } from "@/lib/member";

export const dynamic = "force-dynamic";

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ friend?: string }>;
}) {
  const [{ supabase, profile, user, isAdmin }, params] = await Promise.all([
    loadMemberPage(),
    searchParams,
  ]);
  const friendshipsResult = await supabase
    .from("friendships")
    .select("friend_id")
    .eq("user_id", user.id);
  if (friendshipsResult.error) throw new Error("Could not load your friends");
  const friendIds = (friendshipsResult.data ?? []).map((friendship) => friendship.friend_id);

  let friends: Array<{
    id: string;
    username: string;
    avatar_id: string;
    public_key: string | null;
  }> = [];
  if (friendIds.length) {
    const [profilesResult, keysResult] = await Promise.all([
      supabase.from("profiles").select("id,username,avatar_id").in("id", friendIds),
      supabase.from("member_public_keys").select("user_id,public_key").in("user_id", friendIds),
    ]);
    if (profilesResult.error || keysResult.error) throw new Error("Could not load your friends' profiles");
    const publicKeys = new Map((keysResult.data ?? []).map((key) => [key.user_id, key.public_key]));
    friends = (profilesResult.data ?? [])
      .map((friend) => ({
        ...friend,
        public_key: publicKeys.get(friend.id) ?? null,
      }))
      .sort((left, right) => left.username.localeCompare(right.username));
  }

  const requestsResult = await supabase
    .from("friend_requests")
    .select("id,sender_id")
    .eq("recipient_id", user.id)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  if (requestsResult.error) throw new Error("Could not load friend requests");
  const requestRows = requestsResult.data ?? [];
  let incomingRequests: Array<{
    id: string;
    sender_id: string;
    username: string;
    avatar_id: string;
  }> = [];
  if (requestRows.length) {
    const requestProfiles = await supabase
      .from("profiles")
      .select("id,username,avatar_id")
      .in("id", requestRows.map((request) => request.sender_id));
    if (requestProfiles.error) throw new Error("Could not load friend request profiles");
    const profileById = new Map((requestProfiles.data ?? []).map((member) => [member.id, member]));
    incomingRequests = requestRows.flatMap((request) => {
      const sender = profileById.get(request.sender_id);
      return sender ? [{ ...sender, id: request.id, sender_id: request.sender_id }] : [];
    });
  }

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="messages"
        avatarId={profile.avatar_id}
        eyebrow="OmoPlay · Your circle"
        isAdmin={isAdmin}
        subtitle="Add friends and talk privately with end-to-end encrypted messages."
        title="Messages"
        username={profile.username}
      />
      <section className="panel social-panel" aria-label="Friends and encrypted messages">
        <DirectMessages
          currentUserId={user.id}
          friends={friends}
          incomingRequests={incomingRequests}
          initialFriendId={params.friend}
        />
      </section>
    </main>
  );
}
