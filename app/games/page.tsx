import Link from "next/link";
import { MemberHeader } from "@/components/member-header";
import { loadMemberPage } from "@/lib/member";
import { fetchSmashRound } from "@/lib/smash";

export const dynamic = "force-dynamic";

const comingSoonGames = [
  {
    name: "Mafia: The Last Night",
    description: "Social deduction",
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
  const { supabase, profile, isAdmin } = await loadMemberPage();
  const smashRound = await fetchSmashRound(supabase);
  const smashPlayable = smashRound.pollStatus === "open";
  const smashScheduled = smashRound.pollStatus === "scheduled";

  return (
    <main className="dashboard game-texture">
      <MemberHeader
        active="games"
        avatarId={profile.avatar_id}
        eyebrow="The Chamber · Game vault"
        isAdmin={isAdmin}
        subtitle={`Choose your trial. Death by Speed practice is open, and ${
          smashPlayable
            ? "Smash or Pass is open now."
            : smashScheduled
              ? "Smash or Pass opens soon."
              : "Smash or Pass is between rounds."
        } More games are on their way.`}
        title="The Games"
        username={profile.username}
      />

      <section className="game-option-grid" aria-label="Available and upcoming games">
        <Link
          className="game-option-card game-option-ready"
          href="/games/ludo"
        >
          <span className="game-option-status game-option-status-ready">Playable now</span>
          <h2>Ludo Royale</h2>
          <p>Race four tokens home in a local 2–4 player match.</p>
          <span className="game-option-action">Enter the board →</span>
        </Link>

        <Link
          className={`game-option-card${smashPlayable ? " game-option-ready" : ""}`}
          href="/games/smash-or-pass"
        >
          <span className={`game-option-status${smashPlayable ? " game-option-status-ready" : ""}`}>
            {smashPlayable ? "Playable now" : smashScheduled ? "Opens soon" : "Between rounds"}
          </span>
          <h2>Smash or Pass</h2>
          <p>
            {smashPlayable
              ? "Enter the round, judge the other souls, and follow the crown."
              : "Visit the arena for the latest round or explore completed round results."}
          </p>
          <span className="game-option-action">
            {smashPlayable ? "Enter the arena →" : "Open the arena →"}
          </span>
        </Link>

        <Link
          className="game-option-card game-option-ready"
          href="/games/death-by-speed"
        >
          <span className="game-option-status game-option-status-ready">Playable now</span>
          <h2>Death by Speed</h2>
          <p>Practice any time, or set a verified season record when a season is active.</p>
          <span className="game-option-action">Enter the arcade →</span>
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
