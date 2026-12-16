import { MemberHeader } from "@/components/member-header";
import { LudoGame } from "@/components/ludo/ludo-game";
import { loadMemberPage } from "@/lib/member";

export const dynamic = "force-dynamic";

export default async function LudoPage() {
  const { profile, isAdmin } = await loadMemberPage();

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="games"
        avatarId={profile.avatar_id}
        eyebrow="The Chamber · Royal board"
        isAdmin={isAdmin}
        subtitle="Pass the die around the table. Lead all four tokens home to win."
        title="Ludo Royale"
        username={profile.username}
      />
      <LudoGame />
    </main>
  );
}
