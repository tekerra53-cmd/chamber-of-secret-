"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type PlayerColor = "red" | "green" | "yellow" | "blue";

type Token = {
  id: number;
  progress: number;
};

type Position = { row: number; col: number };
type LudoMode = "solo" | "duo" | "squad";
type LobbyPlayer = { user_id: string | null; username: string; seat: number; color: PlayerColor; player_type: "human" | "computer"; status: "invited" | "accepted" | "declined" };
type LobbyMatch = { id: string; host_id: string; mode: LudoMode; player_count: number; status: "waiting" | "active" | "finished" | "cancelled"; ludo_match_players: LobbyPlayer[] };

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

export function LudoGame({ currentUserId, currentUsername }: { currentUserId: string; currentUsername: string }) {
  const [playerCount, setPlayerCount] = useState(4);
  const [matches, setMatches] = useState<LobbyMatch[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<LobbyMatch | null>(null);
  const [mode, setMode] = useState<LudoMode>("solo");
  const [inviteUsername, setInviteUsername] = useState("");
  const [lobbyBusy, setLobbyBusy] = useState(false);
  const [lobbyError, setLobbyError] = useState("");
  const [tokens, setTokens] = useState(makeTokens);
  const [turn, setTurn] = useState(0);
  const [dice, setDice] = useState<number | null>(null);
  const [rolling, setRolling] = useState(false);
  const [message, setMessage] = useState("Red begins. Roll the die.");
  const [winner, setWinner] = useState<PlayerColor | null>(null);

  const loadMatches = useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("ludo_matches")
      .select("id,host_id,mode,player_count,status,ludo_match_players(user_id,username,seat,color,player_type,status)")
      .in("status", ["waiting", "active"])
      .order("created_at", { ascending: false });
    if (!error) {
      const next = (data ?? []) as LobbyMatch[];
      setMatches(next);
      setSelectedMatch((current) => current ? next.find((match) => match.id === current.id) ?? null : current);
    }
  }, []);

  useEffect(() => {
    void loadMatches();
    const supabase = createClient();
    const channel = supabase.channel("ludo-lobbies")
      .on("postgres_changes", { event: "*", schema: "public", table: "ludo_matches" }, loadMatches)
      .on("postgres_changes", { event: "*", schema: "public", table: "ludo_match_players" }, loadMatches)
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [loadMatches]);

  useEffect(() => {
    if (selectedMatch?.status === "active") reset(selectedMatch.player_count);
  }, [selectedMatch?.id, selectedMatch?.status, selectedMatch?.player_count]);

  async function createLobby() {
    setLobbyBusy(true); setLobbyError("");
    const { data, error } = await createClient().rpc("create_ludo_match", { p_mode: mode });
    if (error) setLobbyError(error.message);
    else { await loadMatches(); setSelectedMatch((await createClient().from("ludo_matches").select("id,host_id,mode,player_count,status,ludo_match_players(user_id,username,seat,color,player_type,status)").eq("id", data).single()).data as LobbyMatch); }
    setLobbyBusy(false);
  }

  async function invitePlayer() {
    if (!selectedMatch || !inviteUsername.trim()) return;
    setLobbyBusy(true); setLobbyError("");
    const { error } = await createClient().rpc("invite_ludo_player", { p_match_id: selectedMatch.id, p_username: inviteUsername.trim() });
    if (error) setLobbyError(error.message); else { setInviteUsername(""); await loadMatches(); }
    setLobbyBusy(false);
  }

  async function respond(matchId: string, accept: boolean) {
    setLobbyBusy(true); setLobbyError("");
    const { error } = await createClient().rpc("respond_ludo_invite", { p_match_id: matchId, p_accept: accept });
    if (error) setLobbyError(error.message); else await loadMatches();
    setLobbyBusy(false);
  }

  const activePlayers = PLAYERS.slice(0, playerCount);
  const seatNames = selectedMatch?.ludo_match_players ?? [];
  const playerName = (player: (typeof PLAYERS)[number]) => seatNames.find((seat) => seat.color === player.id)?.username ?? player.name;
  const mySeat = seatNames.find((seat) => seat.user_id === currentUserId)?.seat;
  const canPlay = selectedMatch?.mode === "solo" || mySeat === turn;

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
    if (rolling || winner || dice !== null || !canPlay) return;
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
            setMessage(`${playerName(next)} had no move. ${playerName(next)}'s turn.`);
          }, 700);
        } else if (movable.length === 1) {
          window.setTimeout(() => {
            moveToken(playerIndex, movable[0].id);
          }, 350);
        } else {
          setMessage(`${playerName(player)} rolled ${result}. Choose a token.`);
        }
      }
    }, 65);
  }

  function moveToken(playerIndex: number, tokenId: number) {
    if (dice === null || rolling || winner || playerIndex !== turn || !canPlay) return;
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

  if (!selectedMatch) {
    const invitations = matches.filter((match) => match.ludo_match_players.some((player) => player.user_id === currentUserId && player.status === "invited"));
    return (
      <section className="ludo-panel ludo-lobby" aria-label="Start a Ludo match">
        <div className="ludo-lobby-intro"><span>LIVE TABLES</span><h2>Choose your Ludo table</h2><p>Invite members by username. A multiplayer board opens only after everyone accepts.</p></div>
        <div className="ludo-mode-grid">
          {([ ["solo", "Solo vs OmoBot", "A quick two-seat game against the computer."], ["duo", "Two players", "Invite one OmoPlay member."], ["squad", "Four players", "Invite three members for a full table."] ] as const).map(([value, title, description]) => <button className={mode === value ? "selected" : ""} key={value} onClick={() => setMode(value)} type="button"><strong>{title}</strong><span>{description}</span></button>)}
        </div>
        <button className="button ludo-create" disabled={lobbyBusy} onClick={createLobby} type="button">{lobbyBusy ? "Opening table..." : "Create table"}</button>
        {matches.filter((match) => match.status === "active").length > 0 && <div className="ludo-invitations"><h3>Your active tables</h3>{matches.filter((match) => match.status === "active").map((match) => <div className="ludo-invite" key={match.id}><span><b>{match.mode === "solo" ? "Solo vs OmoBot" : `${match.player_count}-player match`}</b> · {match.ludo_match_players.map((player) => player.username).join(", ")}</span><button className="button" onClick={() => setSelectedMatch(match)} type="button">Open board</button></div>)}</div>}
        {invitations.length > 0 && <div className="ludo-invitations"><h3>Your invitations</h3>{invitations.map((match) => <div className="ludo-invite" key={match.id}><span><b>{match.ludo_match_players.find((player) => player.seat === 0)?.username}</b> invited you to a {match.player_count}-player match.</span><div><button className="button-secondary" disabled={lobbyBusy} onClick={() => respond(match.id, false)} type="button">Decline</button><button className="button" disabled={lobbyBusy} onClick={() => respond(match.id, true)} type="button">Accept</button></div></div>)}</div>}
        {lobbyError && <p className="ludo-lobby-error">{lobbyError}</p>}
      </section>
    );
  }

  if (selectedMatch.status === "waiting") {
    const isHost = selectedMatch.host_id === currentUserId;
    const openSeats = selectedMatch.player_count - selectedMatch.ludo_match_players.length;
    return (
      <section className="ludo-panel ludo-lobby" aria-label="Ludo waiting room">
        <button className="text-button" onClick={() => setSelectedMatch(null)} type="button">← Back to tables</button>
        <div className="ludo-lobby-intro"><span>WAITING ROOM</span><h2>{selectedMatch.player_count}-player table</h2><p>{isHost ? "Invite the remaining players by their username." : "Your seat is reserved. The board opens when all players accept."}</p></div>
        <div className="ludo-seat-list">{Array.from({ length: selectedMatch.player_count }, (_, seat) => { const player = selectedMatch.ludo_match_players.find((item) => item.seat === seat); return <div key={seat}><span className={`ludo-color-dot ludo-dot-${PLAYERS[seat].id}`} /><b>{player?.username ?? "Open seat"}</b><small>{player?.status ?? "waiting for invite"}</small></div>; })}</div>
        {isHost && openSeats > 0 && <form className="ludo-invite-form" onSubmit={(event) => { event.preventDefault(); void invitePlayer(); }}><input aria-label="Username to invite" onChange={(event) => setInviteUsername(event.target.value)} placeholder="Enter exact username" value={inviteUsername} /><button className="button" disabled={lobbyBusy || !inviteUsername.trim()} type="submit">Invite player</button></form>}
        {lobbyError && <p className="ludo-lobby-error">{lobbyError}</p>}
      </section>
    );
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
              {winner ? `${playerName(activePlayers.find((player) => player.id === winner) ?? activePlayers[0])} wins` : playerName(activePlayers[turn])}
            </div>
          </div>

          <div className="ludo-dice-area">
            <div className={`ludo-die ${rolling ? "rolling" : ""}`} aria-label={dice ? `Die shows ${dice}` : "Die ready"}>
              {dice ?? "?"}
            </div>
            <button
              type="button"
              className="button ludo-roll"
              disabled={rolling || dice !== null || winner !== null || !canPlay}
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
                <strong>{playerName(player)}</strong>
                <span>{tokens[player.id].filter((token) => token.progress === 57).length}/4 home</span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </section>
  );
}
