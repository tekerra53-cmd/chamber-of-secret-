export const DEATH_BY_SPEED_TICK_MS = 1000 / 60;
export const DEATH_BY_SPEED_MAX_TICKS = 5400;
export const DEATH_BY_SPEED_MAX_INPUTS = 1000;
export const DEATH_BY_SPEED_MAX_HITS = 1;

export type DeathBySpeedAction = "left" | "right" | "jump" | "slide";
export type DeathBySpeedHazardKind = "block" | "jump" | "slide";

export interface DeathBySpeedInput {
  tick: number;
  action: DeathBySpeedAction;
}

export interface DeathBySpeedHazard {
  lane: number;
  y: number;
  kind: DeathBySpeedHazardKind;
  checked: boolean;
}

export interface DeathBySpeedPickup {
  lane: number;
  y: number;
}

export interface DeathBySpeedState {
  seed: number;
  randomState: number;
  tick: number;
  lane: number;
  action: "jump" | "slide" | null;
  actionUntilMs: number;
  hits: number;
  seals: number;
  dodges: number;
  score: number;
  lastHitAtMs: number;
  nextHazardAtMs: number;
  nextSealAtMs: number;
  hazards: DeathBySpeedHazard[];
  pickups: DeathBySpeedPickup[];
  finished: boolean;
}

export function createDeathBySpeedState(seed: number): DeathBySpeedState {
  const safeSeed = seed >>> 0 || 1;
  return {
    seed: safeSeed,
    randomState: safeSeed,
    tick: 0,
    lane: 1,
    action: null,
    actionUntilMs: 0,
    hits: 0,
    seals: 0,
    dodges: 0,
    score: 0,
    lastHitAtMs: -10000,
    nextHazardAtMs: 900,
    nextSealAtMs: 1300,
    hazards: [],
    pickups: [],
    finished: false,
  };
}

export function deathBySpeedDuration(state: DeathBySpeedState) {
  return Math.round(state.tick * DEATH_BY_SPEED_TICK_MS);
}

function random(state: DeathBySpeedState) {
  state.randomState =
    (Math.imul(state.randomState, 1664525) + 1013904223) >>> 0;
  return state.randomState / 0x100000000;
}

function applyAction(state: DeathBySpeedState, action: DeathBySpeedAction, elapsedMs: number) {
  if (action === "left") state.lane = Math.max(0, state.lane - 1);
  if (action === "right") state.lane = Math.min(2, state.lane + 1);
  if (action === "jump" || action === "slide") {
    state.action = action;
    state.actionUntilMs = elapsedMs + 650;
  }
}

export function stepDeathBySpeed(
  state: DeathBySpeedState,
  inputs: readonly DeathBySpeedAction[] = [],
) {
  if (state.finished) return state;

  state.tick += 1;
  const elapsedMs = deathBySpeedDuration(state);
  for (const input of inputs) applyAction(state, input, elapsedMs);

  const speed = 210 + Math.min(310, elapsedMs / 260);
  if (elapsedMs >= state.nextHazardAtMs) {
    const kinds: DeathBySpeedHazardKind[] = ["block", "jump", "slide"];
    state.hazards.push({
      lane: Math.floor(random(state) * 3),
      y: -30,
      kind: kinds[Math.floor(random(state) * kinds.length)],
      checked: false,
    });
    state.nextHazardAtMs += Math.max(560, 1050 - elapsedMs / 120);
  }
  if (elapsedMs >= state.nextSealAtMs) {
    state.pickups.push({ lane: Math.floor(random(state) * 3), y: -20 });
    state.nextSealAtMs += 1500 + random(state) * 850;
  }

  for (const hazard of state.hazards) {
    hazard.y += speed / 60;
    if (!hazard.checked && hazard.y >= 375) {
      hazard.checked = true;
      if (hazard.lane === state.lane) {
        const actionActive = state.actionUntilMs > elapsedMs;
        const avoided =
          (hazard.kind === "jump" && state.action === "jump" && actionActive) ||
          (hazard.kind === "slide" && state.action === "slide" && actionActive);
        if (!avoided && elapsedMs - state.lastHitAtMs >= 700) {
          state.hits += 1;
          state.lastHitAtMs = elapsedMs;
        } else if (avoided) {
          state.dodges += 1;
        }
      } else {
        state.dodges += 1;
      }
    }
  }
  state.hazards = state.hazards.filter((hazard) => hazard.y < 540);

  for (const pickup of state.pickups) {
    pickup.y += speed / 60;
    if (pickup.lane === state.lane && Math.abs(pickup.y - 390) < 22) {
      pickup.y = 600;
      state.seals += 1;
    }
  }
  state.pickups = state.pickups.filter((pickup) => pickup.y < 540);

  state.score =
    Math.floor(elapsedMs / 100) + state.seals * 100 + state.dodges * 25;
  state.finished =
    state.hits >= DEATH_BY_SPEED_MAX_HITS ||
    elapsedMs >= DEATH_BY_SPEED_MAX_TICKS * DEATH_BY_SPEED_TICK_MS;
  return state;
}
