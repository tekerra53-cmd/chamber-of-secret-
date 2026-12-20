export type PlayerColor = "red" | "green" | "yellow" | "blue";
export type Token = { id: number; progress: number };
export type GameTokens = Record<PlayerColor, Token[]>;

export type Position = { row: number; col: number };

export type GameAction = {
  tokenId: number;
  dieIndexes: number[];
  destination: number;
};

export type GameState = {
  tokens: Partial<Record<PlayerColor, Token[]>>;
  dice: [number | null, number | null] | null;
  winner: PlayerColor | null;
  consecutiveDoubles: number;
  turnSeat: number;
  event: string;
};

export const PLAYER_COLORS: PlayerColor[] = ["red", "green", "yellow", "blue"];

export const OFFSETS: Record<PlayerColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

export const RING: Position[] = [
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

export const SAFE_RING_INDEXES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const STARTING_RING_INDEXES = new Set([0, 13, 26, 39]);

export const HOME_POSITIONS: Record<PlayerColor, Position[]> = {
  red: [{ row: 2, col: 2 }, { row: 2, col: 4 }, { row: 4, col: 2 }, { row: 4, col: 4 }],
  green: [{ row: 2, col: 10 }, { row: 2, col: 12 }, { row: 4, col: 10 }, { row: 4, col: 12 }],
  yellow: [{ row: 10, col: 10 }, { row: 10, col: 12 }, { row: 12, col: 10 }, { row: 12, col: 12 }],
  blue: [{ row: 10, col: 2 }, { row: 10, col: 4 }, { row: 12, col: 2 }, { row: 12, col: 4 }],
};

export const LANES: Record<PlayerColor, Position[]> = {
  red: Array.from({ length: 6 }, (_, index) => ({ row: 7, col: index + 1 })),
  green: Array.from({ length: 6 }, (_, index) => ({ row: index + 1, col: 7 })),
  yellow: Array.from({ length: 6 }, (_, index) => ({ row: 7, col: 13 - index })),
  blue: Array.from({ length: 6 }, (_, index) => ({ row: 13 - index, col: 7 })),
};

export function makeTokens(): GameTokens {
  return {
    red: [0, 1, 2, 3].map((id) => ({ id, progress: -1 })),
    green: [0, 1, 2, 3].map((id) => ({ id, progress: -1 })),
    yellow: [0, 1, 2, 3].map((id) => ({ id, progress: -1 })),
    blue: [0, 1, 2, 3].map((id) => ({ id, progress: -1 })),
  };
}

export function getRingIndex(color: PlayerColor, progress: number): number {
  return (OFFSETS[color] + progress) % RING.length;
}

export function getTokenPosition(color: PlayerColor, token: Token): Position | null {
  if (token.progress === -1) return HOME_POSITIONS[color][token.id] ?? null;
  if (token.progress <= 51) return RING[getRingIndex(color, token.progress)];
  if (token.progress === 57) return { row: 7, col: 7 };
  return LANES[color][token.progress - 52] ?? null;
}

export function isSafeRingIndex(index: number): boolean {
  return SAFE_RING_INDEXES.has(index) || STARTING_RING_INDEXES.has(index);
}

export function getOpponentBlockade(
  tokens: Partial<Record<PlayerColor, Token[]>>,
  movingColor: PlayerColor,
  ringIndex: number,
): boolean {
  return PLAYER_COLORS.some((color) => {
    if (color === movingColor) return false;
    const count = (tokens[color] ?? []).filter((token) =>
      token.progress >= 0 && token.progress <= 51 &&
      getRingIndex(color, token.progress) === ringIndex
    ).length;
    return count >= 2;
  });
}

export function getValidMoves(
  tokens: Partial<Record<PlayerColor, Token[]>>,
  color: PlayerColor,
  dice: [number | null, number | null],
): GameAction[] {
  const actions = new Map<string, GameAction>();
  const playerTokens = tokens[color] ?? [];
  const usableIndexes = dice.flatMap((value, index) => value === null ? [] : [index]);

  for (const token of playerTokens) {
    if (token.progress === 57) continue;

    for (const dieIndex of usableIndexes) {
      const value = dice[dieIndex];
      if (value === null) continue;
      if (token.progress === -1) {
        if (value !== 6) continue;
        const destination = 0;
        if (!getOpponentBlockade(tokens, color, getRingIndex(color, destination))) {
          actions.set(`${token.id}-${dieIndex}`, { tokenId: token.id, dieIndexes: [dieIndex], destination });
        }
      } else if (token.progress + value <= 57) {
        const destination = token.progress + value;
        let blocked = false;
        if (destination <= 51) {
          for (let progress = token.progress + 1; progress <= destination; progress++) {
            if (getOpponentBlockade(tokens, color, getRingIndex(color, progress))) {
              blocked = true;
              break;
            }
          }
        }
        if (!blocked) actions.set(`${token.id}-${dieIndex}`, {
          tokenId: token.id,
          dieIndexes: [dieIndex],
          destination,
        });
      }
    }

    if (usableIndexes.length === 2) {
      const first = dice[usableIndexes[0]];
      const second = dice[usableIndexes[1]];
      if (first === null || second === null) continue;
      const sum = first + second;
      let destination: number;
      if (token.progress === -1) {
        if (first !== 6 && second !== 6) continue;
        destination = sum - 6;
      } else {
        destination = token.progress + sum;
      }
      if (destination > 57) continue;

      let blocked = false;
      if (token.progress !== -1 && destination <= 51) {
        for (let progress = token.progress + 1; progress <= destination; progress++) {
          if (getOpponentBlockade(tokens, color, getRingIndex(color, progress))) {
            blocked = true;
            break;
          }
        }
      } else if (token.progress === -1) {
        blocked = getOpponentBlockade(tokens, color, getRingIndex(color, destination));
      }
      if (!blocked) actions.set(`${token.id}-both`, {
        tokenId: token.id,
        dieIndexes: usableIndexes,
        destination,
      });
    }
  }

  return [...actions.values()];
}

export function applyMove(
  stateTokens: Partial<Record<PlayerColor, Token[]>>,
  color: PlayerColor,
  action: GameAction,
): { tokens: Partial<Record<PlayerColor, Token[]>>; captured: boolean } {
  const tokens = JSON.parse(JSON.stringify(stateTokens)) as Partial<Record<PlayerColor, Token[]>>;
  const playerTokens = tokens[color] ?? [];
  const token = playerTokens.find((item) => item.id === action.tokenId);
  if (!token) return { tokens, captured: false };
  token.progress = action.destination;

  let captured = false;
  if (action.destination <= 51) {
    const ringIndex = getRingIndex(color, action.destination);
    if (!isSafeRingIndex(ringIndex)) {
      for (const opponent of PLAYER_COLORS) {
        if (opponent === color) continue;
        const opponents = tokens[opponent] ?? [];
        for (const opponentToken of opponents) {
          if (opponentToken.progress >= 0 && opponentToken.progress <= 51 &&
              getRingIndex(opponent, opponentToken.progress) === ringIndex) {
            opponentToken.progress = -1;
            captured = true;
          }
        }
      }
    }
  }

  tokens[color] = playerTokens;
  return { tokens, captured };
}

export function getConsecutiveDoubleCount(previousCount: number, isDouble: boolean): number {
  return isDouble ? previousCount + 1 : 0;
}
