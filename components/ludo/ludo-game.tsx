"use client";

import { useMemo, useState } from "react";

type PlayerColor = "red" | "green" | "yellow" | "blue";

type Token = {
  id: number;
  progress: number;
};

type Position = { row: number; col: number };

const PLAYERS: Array<{
  id: PlayerColor;
  name: string;
  offset: number;
  lane: Position[];
}> = [
  {
    id: "red",
    name: "Red",
    offset: 0,
    lane: Array.from({ length: 6 }, (_, index) => ({ row: 7, col: index + 1 })),
  },
  {
    id: "green",
    name: "Green",
    offset: 13,
    lane: Array.from({ length: 6 }, (_, index) => ({ row: index + 1, col: 7 })),
  },
  {
    id: "yellow",
    name: "Yellow",
    offset: 26,
    lane: Array.from({ length: 6 }, (_, index) => ({ row: 7, col: 13 - index })),
  },
  {
    id: "blue",
    name: "Blue",
    offset: 39,
    lane: Array.from({ length: 6 }, (_, index) => ({ row: 13 - index, col: 7 })),
  },
];

const RING: Position[] = [
  { row: 6, col: 0 }, { row: 6, col: 1 }, { row: 6, col: 2 }, { row: 6, col: 3 },
  { row: 6, col: 4 }, { row: 6, col: 5 }, { row: 5, col: 6 }, { row: 4, col: 6 },
  { row: 3, col: 6 }, { row: 2, col: 6 }, { row: 1, col: 6 }, { row: 0, col: 6 },
  { row: 0, col: 7 }, { row: 0, col: 8 }, { row: 1, col: 8 }, { row: 2, col: 8 },
  { row: 3, col: 8 }, { row: 4, col: 8 }, { row: 5, col: 8 }, { row: 6, col: 9 },
  { row: 6, col: 10 }, { row: 6, col: 11 }, { row: 6, col: 12 }, { row: 6, col: 13 },
  { row: 6, col: 14 }, { row: 7, col: 14 }, { row: 8, col: 14 }, { row: 8, col: 13 },
  { row: 8, col: 12 }, { row: 8, col: 11 }, { row: 8, col: 10 }, { row: 8, col: 9 },
  { row: 9, col: 8 }, { row: 10, col: 8 }, { row: 11, col: 8 }, { row: 12, col: 8 },
  { row: 13, col: 8 }, { row: 14, col: 8 }, { row: 14, col: 7 }, { row: 14, col: 6 },
  { row: 13, col: 6 }, { row: 12, col: 6 }, { row: 11, col: 6 }, { row: 10, col: 6 },
  { row: 9, col: 6 }, { row: 8, col: 5 }, { row: 8, col: 4 }, { row: 8, col: 3 },
  { row: 8, col: 2 }, { row: 8, col: 1 }, { row: 8, col: 0 }, { row: 7, col: 0 },
];

const SAFE_RING_INDEXES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const HOME_POSITIONS: Record<PlayerColor, Position[]> = {
  red: [{ row: 2, col: 2 }, { row: 2, col: 4 }, { row: 4, col: 2 }, { row: 4, col: 4 }],
  green: [{ row: 2, col: 10 }, { row: 2, col: 12 }, { row: 4, col: 10 }, { row: 4, col: 12 }],
  yellow: [{ row: 10, col: 10 }, { row: 10, col: 12 }, { row: 12, col: 10 }, { row: 12, col: 12 }],
  blue: [{ row: 10, col: 2 }, { row: 10, col: 4 }, { row: 12, col: 2 }, { row: 12, col: 4 }],
};

function makeTokens(): Record<PlayerColor, Token[]> {
  return {
    red: [0, 1, 2, 3].map((id) => ({ id, progress: -1 })),
    green: [0, 1, 2, 3].map((id) => ({ id, progress: -1 })),
    yellow: [0, 1, 2, 3].map((id) => ({ id, progress: -1 })),
    blue: [0, 1, 2, 3].map((id) => ({ id, progress: -1 })),
  };
}

function getRingIndex(playerIndex: number, progress: number) {
  return (PLAYERS[playerIndex].offset + progress) % RING.length;
}

function getTokenPosition(playerIndex: number, token: Token): Position | null {
  if (token.progress === -1) {
    return HOME_POSITIONS[PLAYERS[playerIndex].id][token.id];
  }
  if (token.progress <= 51) {
    return RING[getRingIndex(playerIndex, token.progress)];
  }
  if (token.progress === 57) {
    return { row: 7, col: 7 };
  }
  return PLAYERS[playerIndex].lane[token.progress - 52];
}

export function LudoGame() {
  const [playerCount, setPlayerCount] = useState(4);
  const [tokens, setTokens] = useState(makeTokens);
  const [turn, setTurn] = useState(0);
  const [dice, setDice] = useState<number | null>(null);
  const [rolling, setRolling] = useState(false);
  const [message, setMessage] = useState("Red begins. Roll the die.");
  const [winner, setWinner] = useState<PlayerColor | null>(null);

  const activePlayers = PLAYERS.slice(0, playerCount);

  const boardCells = useMemo(() => {
    const cells = [];
    for (let row = 0; row < 15; row++) {
      for (let col = 0; col < 15; col++) {
        let className = "ludo-cell";
        if (row < 6 && col < 6) className += " ludo-home ludo-home-red";
        else if (row < 6 && col > 8) className += " ludo-home ludo-home-green";
        else if (row > 8 && col > 8) className += " ludo-home ludo-home-yellow";
        else if (row > 8 && col < 6) className += " ludo-home ludo-home-blue";
        else if (row >= 6 && row <= 8 && col >= 6 && col <= 8) className += " ludo-center";

        const ringIndex = RING.findIndex((cell) => cell.row === row && cell.col === col);
        if (ringIndex >= 0) {
          className += " ludo-track";
          if (SAFE_RING_INDEXES.has(ringIndex)) className += " ludo-safe";
        }

        const lanePlayer = activePlayers.find((player) => {
          const laneIndex = player.lane.findIndex((cell) => cell.row === row && cell.col === col);
          return laneIndex >= 0;
        });
        if (lanePlayer) className += ` ludo-lane ludo-lane-${lanePlayer.id}`;

        const tokenStack = activePlayers.flatMap((player, playerIndex) =>
          tokens[player.id]
            .filter((token) => {
              const position = getTokenPosition(playerIndex, token);
              return position?.row === row && position?.col === col;
            })
            .map((token) => ({ player, token })),
        );

        cells.push(
          <div className={className} key={`${row}-${col}`}>
            {ringIndex >= 0 && SAFE_RING_INDEXES.has(ringIndex) && (
              <span className="ludo-star" aria-hidden="true">★</span>
            )}
            {tokenStack.length > 0 && (
              <div className="ludo-token-stack">
                {tokenStack.map(({ player, token }) => (
                  <button
                    type="button"
                    key={`${player.id}-${token.id}`}
                    aria-label={`Move ${player.name} token ${token.id + 1}`}
                    className={`ludo-token ludo-token-${player.id}${turn === activePlayers.indexOf(player) ? " ludo-token-active" : ""}`}
                    onClick={() => moveToken(activePlayers.indexOf(player), token.id)}
                  >
                    {token.id + 1}
                  </button>
                ))}
              </div>
            )}
          </div>,
        );
      }
    }
    return cells;
  }, [tokens, turn, activePlayers, dice]);

  function reset(nextPlayerCount = playerCount) {
    setPlayerCount(nextPlayerCount);
    setTokens(makeTokens());
    setTurn(0);
    setDice(null);
    setRolling(false);
    setWinner(null);
    setMessage(`${PLAYERS[0].name} begins. Roll the die.`);
  }

  function rollDice() {
    if (rolling || winner || dice !== null) return;
    setRolling(true);
    let ticks = 0;
    const timer = window.setInterval(() => {
      setDice(Math.floor(Math.random() * 6) + 1);
      ticks += 1;
      if (ticks >= 8) {
        window.clearInterval(timer);
        const result = Math.floor(Math.random() * 6) + 1;
        setDice(result);
        setRolling(false);

        const playerIndex = turn;
        const player = activePlayers[playerIndex];
        const movable = tokens[player.id].filter((token) => {
          if (token.progress === -1) return result === 6;
          return token.progress + result <= 57;
        });
        if (movable.length === 0) {
          window.setTimeout(() => {
            setTurn((turn + 1) % activePlayers.length);
            setDice(null);
            const next = activePlayers[(turn + 1) % activePlayers.length];
            setMessage(`${next.name} had no move. ${next.name}'s turn.`);
          }, 700);
        } else if (movable.length === 1) {
          window.setTimeout(() => {
            moveToken(playerIndex, movable[0].id);
          }, 350);
        } else {
          setMessage(`${player.name} rolled ${result}. Choose a token.`);
        }
      }
    }, 65);
  }

  function moveToken(playerIndex: number, tokenId: number) {
    if (dice === null || rolling || winner || playerIndex !== turn) return;
    const player = activePlayers[playerIndex];
    const token = tokens[player.id][tokenId];
    if (token.progress === -1) {
      if (dice !== 6) return;
    } else if (token.progress + dice > 57) {
      return;
    }

    const nextProgress = token.progress === -1 ? 0 : token.progress + dice;
    const nextTokens = {
      ...tokens,
      [player.id]: tokens[player.id].map((item) =>
        item.id === tokenId ? { ...item, progress: nextProgress } : item,
      ),
    };

    let captureMessage = "";
    if (nextProgress <= 51) {
      const movedRingIndex = getRingIndex(playerIndex, nextProgress);
      if (!SAFE_RING_INDEXES.has(movedRingIndex)) {
        activePlayers.forEach((other, otherIndex) => {
          if (other.id === player.id) return;
          nextTokens[other.id] = nextTokens[other.id].map((otherToken) => {
            if (otherToken.progress < 0 || otherToken.progress > 51) return otherToken;
            if (getRingIndex(otherIndex, otherToken.progress) === movedRingIndex) {
              captureMessage = ` ${player.name} captured ${other.name}!`;
              return { ...otherToken, progress: -1 };
            }
            return otherToken;
          });
        });
      }
    }

    setTokens(nextTokens);
    const allHome = nextTokens[player.id].every((item) => item.progress === 57);
    if (allHome) {
      setWinner(player.id);
      setMessage(`${player.name} wins!`);
      setDice(null);
      return;
    }

    if (nextProgress === 57) captureMessage = `${captureMessage ? captureMessage + " " : ""}${player.name} brought a token home!`;
    if (dice === 6) {
      setMessage(`${player.name} rolled 6${captureMessage}. Roll again.`);
      setDice(null);
    } else {
      const nextTurn = (turn + 1) % activePlayers.length;
      setTurn(nextTurn);
      setDice(null);
      setMessage(`${captureMessage ? captureMessage.trim() + ". " : ""}${activePlayers[nextTurn].name}'s turn.`);
    }
  }

  return (
    <section className="ludo-panel" aria-label="Ludo Royale game">
      <div className="ludo-toolbar">
        <div className="ludo-player-count" aria-label="Number of players">
          {[2, 3, 4].map((count) => (
            <button
              type="button"
              className={playerCount === count ? "selected" : ""}
              key={count}
              onClick={() => reset(count)}
            >
              {count} players
            </button>
          ))}
        </div>
        <button className="button-secondary" type="button" onClick={() => reset()}>
          New match
        </button>
      </div>

      <div className="ludo-layout">
        <div className="ludo-board-wrap">
          <div className="ludo-board" role="grid" aria-label="Ludo board">
            {boardCells}
          </div>
        </div>

        <aside className="ludo-sidebar">
          <div className="ludo-turn-card">
            <span className="ludo-label">Current turn</span>
            <div className="ludo-turn-name">
              <span className={`ludo-color-dot ludo-dot-${activePlayers[turn].id}`} />
              {winner ? `${activePlayers.find((player) => player.id === winner)?.name} wins` : activePlayers[turn].name}
            </div>
          </div>

          <div className="ludo-dice-area">
            <div className={`ludo-die ${rolling ? "rolling" : ""}`} aria-label={dice ? `Die shows ${dice}` : "Die ready"}>
              {dice ?? "?"}
            </div>
            <button
              type="button"
              className="button ludo-roll"
              disabled={rolling || dice !== null || winner !== null}
              onClick={rollDice}
            >
              {rolling ? "Rolling..." : dice === null ? "Roll die" : "Choose token"}
            </button>
          </div>

          <p className="ludo-message" aria-live="polite">{message}</p>

          <div className="ludo-scoreboard">
            {activePlayers.map((player, playerIndex) => (
              <div className={turn === playerIndex && !winner ? "active" : ""} key={player.id}>
                <span className={`ludo-color-dot ludo-dot-${player.id}`} />
                <strong>{player.name}</strong>
                <span>{tokens[player.id].filter((token) => token.progress === 57).length}/4 home</span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </section>
  );
}
