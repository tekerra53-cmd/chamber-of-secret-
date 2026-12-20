"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getValidMoves, makeTokens as makeEngineTokens, type GameState } from "@/lib/ludo-engine";

type PlayerColor = "red" | "green" | "yellow" | "blue";

type Token = {
  id: number;
  progress: number;
};

type Position = { row: number; col: number };
type LudoMode = "duo" | "trio" | "squad";
type LobbyPlayer = { user_id: string | null; username: string; seat: number; color: PlayerColor; player_type: "human" | "computer"; status: "invited" | "accepted" | "declined" };
type LobbyMatch = { id: string; host_id: string; mode: LudoMode; player_count: number; status: "waiting" | "active" | "finished" | "cancelled"; turn_seat?: number; game_state?: GameState | null; ludo_match_players: LobbyPlayer[] };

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
  const [playerCount, setPlayerCount] = useState(2);
  const [matches, setMatches] = useState<LobbyMatch[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<LobbyMatch | null>(null);
  const [mode, setMode] = useState<LudoMode>("duo");
  const [inviteUsername, setInviteUsername] = useState("");
  const [lobbyBusy, setLobbyBusy] = useState(false);
  const [lobbyError, setLobbyError] = useState("");
  const [tokens, setTokens] = useState(makeTokens);
  const [turn, setTurn] = useState(0);
  const [dice, setDice] = useState<[number | null, number | null] | null>(null);
  const [selectedDie, setSelectedDie] = useState<number | null>(null);
  const [combinedDice, setCombinedDice] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [message, setMessage] = useState("Red begins. Roll both dice.");
  const [winner, setWinner] = useState<PlayerColor | null>(null);
  const [resultBusy, setResultBusy] = useState(false);
  const [resultStatus, setResultStatus] = useState("");
  const [rulesOpen, setRulesOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");

  const loadMatches = useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("ludo_matches")
      .select("id,host_id,mode,player_count,status,turn_seat,game_state,ludo_match_players(user_id,username,seat,color,player_type,status)")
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
    if (selectedMatch?.player_count) setPlayerCount(selectedMatch.player_count);
  }, [selectedMatch?.id, selectedMatch?.status, selectedMatch?.player_count]);

  useEffect(() => {
    const state = selectedMatch?.game_state;
    if (!state) return;
    if (state.tokens && Object.keys(state.tokens).length) {
      setTokens((current) => ({
        red: state.tokens.red ?? current.red,
        green: state.tokens.green ?? current.green,
        yellow: state.tokens.yellow ?? current.yellow,
        blue: state.tokens.blue ?? current.blue,
      }));
    }
    if (typeof state.turnSeat === "number") setTurn(state.turnSeat);
    else if (typeof selectedMatch.turn_seat === "number") setTurn(selectedMatch.turn_seat);
    if (Array.isArray(state.dice)) setDice([state.dice[0] ?? null, state.dice[1] ?? null]);
    else setDice(null);
    if (state.winner) setWinner(state.winner);
    if (state.event) setMessage(state.event);
  }, [selectedMatch?.game_state, selectedMatch?.turn_seat]);

  async function createLobby() {
    setLobbyBusy(true); setLobbyError("");
    const { data, error } = await createClient().rpc("create_ludo_match", { p_mode: mode });
    if (error) setLobbyError(error.message);
    else { await loadMatches(); setSelectedMatch((await createClient().from("ludo_matches").select("id,host_id,mode,player_count,status,turn_seat,game_state,ludo_match_players(user_id,username,seat,color,player_type,status)").eq("id", data).single()).data as LobbyMatch); }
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

  async function joinTable(matchId: string) {
    setLobbyBusy(true); setLobbyError("");
    const { error } = await createClient().rpc("join_ludo_match", { p_match_id: matchId });
    if (error) setLobbyError(error.message); else await loadMatches();
    setLobbyBusy(false);
  }

  async function finishMatch(winningColor: PlayerColor) {
    if (!selectedMatch) return;
    const { error } = await createClient().rpc("finish_ludo_match", { p_match_id: selectedMatch.id, p_winner_color: winningColor });
    if (!error) setSelectedMatch((current) => current ? { ...current, status: "finished" } : current);
  }

  async function publishResult() {
    if (!selectedMatch) return;
    setResultBusy(true); setResultStatus("");
    const { error } = await createClient().rpc("publish_ludo_result", { p_match_id: selectedMatch.id });
    setResultStatus(error ? error.message : "Victory shared with your friends.");
    setResultBusy(false);
  }

  async function copyInviteLink() {
    if (!selectedMatch) return;
    const url = `${window.location.origin}/games/ludo?room=${selectedMatch.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopyStatus("Invite copied");
    } catch {
      setCopyStatus("Copy unavailable");
    }
    window.setTimeout(() => setCopyStatus(""), 1800);
  }

  const activePlayers = PLAYERS.slice(0, playerCount);
  const seatNames = selectedMatch?.ludo_match_players ?? [];
  const playerName = (player: (typeof PLAYERS)[number]) => seatNames.find((seat) => seat.color === player.id)?.username ?? player.name;
  const mySeat = seatNames.find((seat) => seat.user_id === currentUserId)?.seat;
  const canPlay = mySeat === turn && selectedMatch?.status === "active";
  const activeDie = selectedDie === null ? null : dice?.[selectedDie] ?? null;
  const canMoveWith = (token: Token, value: number | null) => value !== null && (token.progress === -1 ? value === 6 : token.progress + value <= 57);
  const legalMoveTokenIds = useMemo(() => {
    if (!dice || !activePlayers[turn]) return new Set<number>();
    return new Set(
      getValidMoves(tokens, activePlayers[turn].id, dice)
        .filter((action) =>
          combinedDice
            ? action.dieIndexes.length === 2
            : selectedDie !== null && action.dieIndexes.length === 1 && action.dieIndexes[0] === selectedDie
        )
        .map((action) => action.tokenId),
    );
  }, [tokens, turn, activePlayers, dice, combinedDice, selectedDie]);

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
                    className={`ludo-token ludo-token-${player.id}${turn === activePlayers.indexOf(player) ? " ludo-token-active" : ""}${turn === activePlayers.indexOf(player) && legalMoveTokenIds.has(token.id) ? " ludo-token-movable" : ""}`}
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
  }, [tokens, turn, activePlayers, dice, activeDie, legalMoveTokenIds]);

  function reset() {
    if (selectedMatch?.player_count) setPlayerCount(selectedMatch.player_count);
    setTokens(makeTokens());
    setTurn(0);
    setDice(null);
    setSelectedDie(null);
    setCombinedDice(false);
    setRolling(false);
    setWinner(null);
    setMessage(`${PLAYERS[0].name} begins. Roll both dice.`);
  }

  function rollDice() {
    if (rolling || winner || dice !== null || !canPlay || !selectedMatch) return;
    setRolling(true);
    setDice([null, null]);
    setSelectedDie(null);
    setCombinedDice(false);
    const animationTimer = window.setInterval(() => {
      setDice([
        Math.floor(Math.random() * 6) + 1,
        Math.floor(Math.random() * 6) + 1,
      ]);
    }, 90);
    void (async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 700));
      const { data, error } = await createClient().rpc("ludo_roll_dice", {
        p_match_id: selectedMatch.id,
      });
      window.clearInterval(animationTimer);
      setRolling(false);
      if (error) {
        setDice(null);
        setSelectedDie(null);
        setCombinedDice(false);
        setMessage(error.message);
        return;
      }
      if (data) {
        setSelectedMatch((current) => current ? { ...current, game_state: data as GameState } : current);
      }
    })();
  }

  function moveToken(playerIndex: number, tokenId: number) {
    if (!selectedMatch || dice === null || rolling || winner || playerIndex !== turn || !canPlay) return;
    const dieIndexes = combinedDice ? [1, 2] : selectedDie === null ? null : [selectedDie + 1];
    if (!dieIndexes) return;
    void (async () => {
      const { data, error } = await createClient().rpc("ludo_move_token", {
        p_match_id: selectedMatch.id,
        p_token_id: tokenId,
        p_die_indexes: dieIndexes,
      });
      if (error) {
        setMessage(error.message);
        return;
      }
      if (data) {
        setSelectedMatch((current) => current ? { ...current, game_state: data as GameState } : current);
        setSelectedDie(null);
        setCombinedDice(false);
        const winnerColor = (data as GameState).winner;
        if (winnerColor) {
          setWinner(winnerColor);
          void finishMatch(winnerColor);
        }
      }
    })();
  }

  if (!selectedMatch) {
    const openTables = matches.filter((match) => match.status === "waiting");
    const ongoingTables = matches.filter((match) => match.status === "active");
    return (
      <section className="ludo-panel ludo-lobby" aria-label="Start a Ludo match">
        <div className="ludo-lobby-intro"><span>LIVE TABLES</span><h2>Choose your Ludo table</h2><p>Every table is human-only. It starts only after every required player has joined.</p></div>
        <div className="ludo-mode-grid">
          {([ ["duo", "Two-player duel", "Open a table for one opponent."], ["trio", "Three-player Royale", "Open a table and fill two more seats."], ["squad", "Four-player Royale", "Open a table and fill three more seats."] ] as const).map(([value, title, description]) => <button className={mode === value ? "selected" : ""} key={value} onClick={() => setMode(value)} type="button"><strong>{title}</strong><span>{description}</span></button>)}
        </div>
        <button className="button ludo-create" disabled={lobbyBusy} onClick={createLobby} type="button">{lobbyBusy ? "Opening table..." : "Create table"}</button>
        {openTables.length > 0 && <div className="ludo-invitations"><h3>Open tables</h3>{openTables.map((match) => { const seated = match.ludo_match_players.some((player) => player.user_id === currentUserId); return <div className="ludo-invite" key={match.id}><span><b>{match.player_count}-player {match.mode === "duo" ? "duel" : "Royale"}</b> · {match.ludo_match_players.map((player) => player.username).join(", ")} · {match.player_count - match.ludo_match_players.length} seat{match.player_count - match.ludo_match_players.length === 1 ? "" : "s"} open</span>{seated ? <button className="button-secondary" onClick={() => setSelectedMatch(match)} type="button">View table</button> : <button className="button" disabled={lobbyBusy} onClick={() => void joinTable(match.id)} type="button">Join table</button>}</div>; })}</div>}
        {ongoingTables.length > 0 && <div className="ludo-invitations"><h3>Ongoing games</h3>{ongoingTables.map((match) => { const seated = match.ludo_match_players.some((player) => player.user_id === currentUserId); return <div className="ludo-invite" key={match.id}><span><b>{match.player_count}-player game in progress</b> · {match.ludo_match_players.map((player) => player.username).join(" vs ")}</span>{seated ? <button className="button" onClick={() => setSelectedMatch(match)} type="button">Resume game</button> : <small className="ludo-ongoing-label">IN PROGRESS</small>}</div>; })}</div>}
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
        <div className="ludo-lobby-intro"><span>WAITING ROOM</span><h2>{selectedMatch.player_count}-player table</h2><p>{isHost ? "Your table is visible to OmoPlay members. It opens when every seat is filled." : "Join this public table to reserve your seat. The board opens when every seat is filled."}</p></div>
        <div className="ludo-seat-list">{Array.from({ length: selectedMatch.player_count }, (_, seat) => { const player = selectedMatch.ludo_match_players.find((item) => item.seat === seat); return <div key={seat}><span className={`ludo-color-dot ludo-dot-${PLAYERS[seat].id}`} /><b>{player?.username ?? "Open seat"}</b><small>{player?.status ?? "waiting for invite"}</small></div>; })}</div>
        {!seatNames.some((player) => player.user_id === currentUserId) && openSeats > 0 && <button className="button" disabled={lobbyBusy} onClick={() => void joinTable(selectedMatch.id)} type="button">Join this table</button>}
        {lobbyError && <p className="ludo-lobby-error">{lobbyError}</p>}
      </section>
    );
  }

  return (
    <section className="ludo-panel" aria-label="Ludo Royale game">
      <div className="ludo-toolbar">
        <div className="ludo-royale-title">
          <span className="ludo-crown" aria-hidden="true">♛</span>
          <div><small>OMO PLAY · COMPETITIVE TABLE</small><h2>Ludo Royale</h2></div>
        </div>
        <div className="ludo-player-count" aria-label="Number of players">
          <button type="button" className="selected" disabled>
            {playerCount} players
          </button>
        </div>
        <button className="button-secondary" type="button" onClick={() => reset()}>
          New match
        </button>
        <div className="ludo-table-actions">
          <span className="ludo-room-id">ROOM {selectedMatch.id.slice(0, 6).toUpperCase()}</span>
          <button className="ludo-icon-button" type="button" onClick={() => void copyInviteLink()} aria-label="Copy room invitation link">⧉</button>
          <button className="ludo-icon-button" type="button" onClick={() => setRulesOpen(true)} aria-label="Open Ludo rules">?</button>
        </div>
      </div>

      <div className="ludo-player-slots" aria-label="Players at the table">
        {activePlayers.map((player, playerIndex) => {
          const homeCount = tokens[player.id].filter((token) => token.progress === 57).length;
          return <div className={`ludo-player-slot ludo-slot-${player.id}${turn === playerIndex && !winner ? " active" : ""}`} key={player.id}>
            <span className={`ludo-player-avatar ludo-dot-${player.id}`}>{playerName(player).slice(0, 1).toUpperCase()}</span>
            <span><strong>{playerName(player)}</strong><small>{homeCount}/4 tokens home</small></span>
            {turn === playerIndex && !winner && <em>TURN</em>}
          </div>;
        })}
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
            <div className="ludo-dice-pair" aria-label={dice ? `Dice show ${dice[0] ?? "used"} and ${dice[1] ?? "used"}` : "Dice ready"}>
              {[0, 1].map((index) => <button type="button" key={index} className={`ludo-die ${rolling ? "rolling" : ""}${selectedDie === index && !combinedDice ? " selected" : ""}${dice?.[index] === null ? " used" : ""}`} disabled={!dice?.[index] || rolling} onClick={() => { setSelectedDie(index); setCombinedDice(false); setMessage(`Die ${index + 1}: ${dice?.[index]}. Choose a glowing token.`); }}>
                <span className="ludo-die-value">{dice?.[index] ?? "•"}</span>
              </button>)}
            </div>
            {dice?.[0] !== null && dice?.[1] !== null && (
              <button
                type="button"
                className={`button-secondary${combinedDice ? " selected" : ""}`}
                disabled={rolling}
                onClick={() => {
                  setCombinedDice(true);
                  setSelectedDie(null);
                  setMessage(`Combined move: ${(dice?.[0] ?? 0) + (dice?.[1] ?? 0)} squares. Choose a glowing token.`);
                }}
              >
                Move both dice
              </button>
            )}
            <button
              type="button"
              className="button ludo-roll"
              disabled={rolling || dice !== null || winner !== null || !canPlay}
              onClick={rollDice}
            >
              {rolling ? "Rolling..." : dice === null ? "Roll Dice" : selectedDie === null ? "Choose a Die" : "Choose Token"}
            </button>
          </div>

          <p className="ludo-message" aria-live="polite">{message}</p>

          {winner && selectedMatch.status === "finished" && mySeat === seatNames.find((player) => player.color === winner)?.seat && (
            <div className="ludo-result-share">
              <strong>Royal victory</strong>
              <span>Share this result in your friends' news feed?</span>
              <button className="button" disabled={resultBusy || resultStatus === "Victory shared with your friends."} onClick={() => void publishResult()} type="button">{resultBusy ? "Sharing..." : resultStatus === "Victory shared with your friends." ? "Shared" : "Post victory"}</button>
              {resultStatus && <small>{resultStatus}</small>}
            </div>
          )}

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
      {copyStatus && <p className="ludo-copy-toast" role="status">{copyStatus}</p>}
      {rulesOpen && <div className="ludo-rules-backdrop" role="presentation" onClick={() => setRulesOpen(false)}><section className="ludo-rules" role="dialog" aria-modal="true" aria-label="Ludo Royale rules" onClick={(event) => event.stopPropagation()}><button className="ludo-rules-close" type="button" onClick={() => setRulesOpen(false)} aria-label="Close rules">×</button><span>TABLE RULES</span><h3>How to play</h3><p>Pick a die, then move one of its glowing tokens. A token needs a 6 to leave home. Land on an opponent outside a gold safe zone to send it back home.</p><p>Use each die separately. Doubles grant another roll. You need the exact value to bring a token into the final center.</p><button className="button" type="button" onClick={() => setRulesOpen(false)}>Got it</button></section></div>}
    </section>
  );
}
