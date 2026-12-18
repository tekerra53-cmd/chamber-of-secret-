import Link from "next/link";
import { MemberHeader } from "@/components/member-header";
import { ProfileAvatar } from "@/components/profile-avatar";
import { saveProfileAvatar } from "@/app/profile/actions";
import { loadMemberPage } from "@/lib/member";
import { profileAvatars } from "@/lib/profile-avatars";

export const dynamic = "force-dynamic";

const errorMessages: Record<string, string> = {
  avatar: "Choose one of the available avatars.",
  save: "We couldn't save your avatar. Please try again.",
};

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const [{ user, profile, isAdmin, supabase }, params] = await Promise.all([
    loadMemberPage(),
    searchParams,
  ]);
  const errorMessage = params.error ? errorMessages[params.error] : undefined;
  const [friendCountResult, requestCountResult] = await Promise.all([
    supabase.from("friendships").select("friend_id", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("friend_requests").select("id", { count: "exact", head: true }).eq("recipient_id", user.id).eq("status", "pending"),
  ]);
  if (friendCountResult.error || requestCountResult.error) {
    throw new Error("Could not load your social profile");
  }

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="profile"
        avatarId={profile.avatar_id}
        eyebrow="OmoPlay · Your account"
        isAdmin={isAdmin}
        subtitle="Manage your public identity and choose an avatar for OmoPlay."
        title="Your profile"
        username={profile.username}
      />

      <section className="profile-overview panel" aria-labelledby="profile-details-title">
        <ProfileAvatar
          avatarId={profile.avatar_id}
          className="profile-overview-avatar"
          decorative
        />
        <div>
          <div className="eyebrow">Member profile</div>
          <h2 id="profile-details-title">{profile.username}</h2>
          <dl className="profile-details">
            <div><dt>Email</dt><dd>{user.email ?? "Not available"}</dd></div>
            <div><dt>Account type</dt><dd>{isAdmin ? "Main administrator" : "OmoPlay member"}</dd></div>
            <div><dt>Member since</dt><dd>{new Date(user.created_at).toLocaleDateString()}</dd></div>
            <div><dt>Friends</dt><dd><Link href="/messages">{friendCountResult.count ?? 0}</Link></dd></div>
            <div><dt>Friend requests</dt><dd><Link href="/messages">{requestCountResult.count ?? 0}</Link></dd></div>
          </dl>
        </div>
      </section>

      <section className="panel profile-avatar-panel" aria-labelledby="avatar-picker-title">
        <div className="admin-section-heading">
          <div>
            <h2 id="avatar-picker-title">Choose your avatar</h2>
            <p className="muted">Pick one of OmoPlay’s ten original portraits for your profile.</p>
          </div>
          <span className="admin-count">10 portraits</span>
        </div>

        {params.saved === "1" && (
          <p className="form-success" role="status">Your profile avatar has been saved.</p>
        )}
        {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}

        <form action={saveProfileAvatar}>
          <div className="profile-avatar-grid">
            {profileAvatars.map((avatar) => (
              <label className="profile-avatar-option" key={avatar.id}>
                <input
                  aria-label={`Choose ${avatar.name} avatar`}
                  defaultChecked={profile.avatar_id === avatar.id}
                  name="avatarId"
                  required
                  type="radio"
                  value={avatar.id}
                />
                <span className="profile-avatar-art">
                  <ProfileAvatar avatarId={avatar.id} decorative />
                </span>
                <span className="profile-avatar-name">{avatar.name}</span>
                <span className="profile-avatar-selected">Selected</span>
              </label>
            ))}
          </div>
          <div className="profile-avatar-submit">
            <button className="button" type="submit">Save avatar</button>
          </div>
        </form>
      </section>
    </main>
  );
}
