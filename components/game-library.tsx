import Link from "next/link";

type SmashStatus = "none" | "open" | "scheduled" | "closed";

export function GameLibrary({
  smashStatus,
  seasonActive,
}: {
  smashStatus: SmashStatus;
  seasonActive: boolean;
}) {
  const smashStatusLabel = {
    none: "No round yet",
    open: "Voting is open",
    scheduled: "Opens soon",
    closed: "Between rounds",
  }[smashStatus];

  return (
    <section className="game-library" aria-labelledby="game-library-title">
      <div className="game-library-heading">
        <div>
          <div className="eyebrow">Available games</div>
          <h2 id="game-library-title">Choose a game</h2>
          <p className="muted">Open a game to see its rules and start playing.</p>
        </div>
      </div>

      <div className="game-option-grid">
        <Link className="game-option-card game-option-ready game-card-ludo" href="/games/ludo">
          <span aria-hidden="true" className="game-option-mark">01</span>
          <span className="game-option-status game-option-status-ready">2–4 players · Same device</span>
          <h3>Ludo</h3>
          <p>Take turns rolling the die and race your tokens home together.</p>
          <span className="game-option-action">Play Ludo →</span>
        </Link>

        <Link
          className={`game-option-card game-card-smash${smashStatus === "open" ? " game-option-ready" : ""}`}
          href="/games/smash-or-pass"
        >
          <span aria-hidden="true" className="game-option-mark">02</span>
          <span className={`game-option-status${smashStatus === "open" ? " game-option-status-ready" : ""}`}>
            {smashStatusLabel}
          </span>
          <h3>Smash or Pass</h3>
          <p>Vote on featured entries during a round, then explore results and the live lounge.</p>
          <span className="game-option-action">
            {smashStatus === "open" ? "Vote now →" : "Open game →"}
          </span>
        </Link>

        <Link className="game-option-card game-option-ready game-card-speed" href="/games/death-by-speed">
          <span aria-hidden="true" className="game-option-mark">03</span>
          <span className="game-option-status game-option-status-ready">
            {seasonActive ? "Ranked season open" : "Practice available"}
          </span>
          <h3>Death by Speed</h3>
          <p>A solo arcade challenge. Practice any time; ranked runs count during an active season.</p>
          <span className="game-option-action">Start playing →</span>
        </Link>
      </div>
    </section>
  );
}
