import Link from "next/link";
import { MemberHeader } from "@/components/member-header";
import { loadMemberPage } from "@/lib/member";

export const dynamic = "force-dynamic";

const comingSoonGames = [
  {
    name: "Mafia: The Last Night",
    description: "Social deduction",
  },
  {
    name: "Death by Speed",
    description: "Timed multiplayer quiz",
  },
  {
    name: "Escape the Chamber",
    description: "Puzzle and escape-room challenges",
  },
  {
    name: "The Assassin’s Contract",
    description: "Secret virtual missions",
  },
  {
    name: "The Devil’s Table",
    description: "Bluffing and virtual betting",
  },
  {
    name: "The Betrayal Room",
    description: "Team-based traitor game",
  },
  {
    name: "Kingdom of Shadows",
    description: "Seasonal territory strategy",
  },
  {
    name: "The Cursed Vault",
    description: "Risk-and-reward mystery challenges",
  },
];

export default async function GamesPage() {
  const { profile, isAdmin } = await loadMemberPage();

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="games"
        avatarId={profile.avatar_id}
        eyebrow="The Chamber · Game vault"
        isAdmin={isAdmin}
        subtitle="Choose your trial. Smash or Pass is open now; more games are on their way."
        title="The Games"
        username={profile.username}
      />

      <section className="game-option-grid" aria-label="Available and upcoming games">
        <Link
          className="game-option-card game-option-ready"
          href="/games/smash-or-pass"
        >
          <span className="game-option-status game-option-status-ready">Playable now</span>
          <h2>Smash or Pass</h2>
          <p>Enter the round, judge the other souls, and follow the crown.</p>
          <span className="game-option-action">Enter the arena →</span>
        </Link>

        {comingSoonGames.map((game) => (
          <Link
            className="game-option-card"
            href="/games/smash-or-pass"
            key={game.name}
          >
            <span className="game-option-status">Coming soon</span>
            <h2>{game.name}</h2>
            <p>{game.description}</p>
            <span className="game-option-action">Play Smash or Pass for now →</span>
          </Link>
        ))}
      </section>
    </main>
  );
}
