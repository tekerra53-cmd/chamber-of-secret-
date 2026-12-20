import assert from "node:assert/strict";
import test from "node:test";
import {
  applyMove,
  getConsecutiveDoubleCount,
  getOpponentBlockade,
  getValidMoves,
  isSafeRingIndex,
  makeTokens,
  type GameTokens,
} from "./ludo-engine.ts";

test("a yard token requires 6 and enters at progress zero", () => {
  const tokens = makeTokens();
  const moves = getValidMoves(tokens, "red", [6, 3]);
  assert(moves.some((move) => move.tokenId === 0 && move.destination === 0));
});

test("a combined 6 and 3 move advances a yard token by 3", () => {
  const tokens = makeTokens();
  const moves = getValidMoves(tokens, "red", [6, 3]);
  assert(moves.some((move) => move.tokenId === 0 && move.destination === 3 && move.dieIndexes.length === 2));
});

test("a combined 6 and 2 move releases and advances a yard token by 2", () => {
  const tokens = makeTokens();
  const moves = getValidMoves(tokens, "red", [6, 2]);
  assert(moves.some((move) => move.tokenId === 0 && move.destination === 2 && move.dieIndexes.length === 2));
});

test("landing on an opponent on unsafe square captures", () => {
  const tokens = makeTokens() as GameTokens;
  tokens.red[0].progress = 9;
  tokens.blue[0].progress = 23;
  const action = { tokenId: 0, dieIndexes: [0], destination: 10 };
  const result = applyMove(tokens, "red", action);
  assert.equal(result.captured, true);
  assert.equal(result.tokens.blue?.[0].progress, -1);
});

test("safe squares protect tokens from capture", () => {
  assert.equal(isSafeRingIndex(0), true);
  assert.equal(isSafeRingIndex(13), true);
  assert.equal(isSafeRingIndex(26), true);
  assert.equal(isSafeRingIndex(39), true);
  assert.equal(isSafeRingIndex(8), true);
});

test("two friendly tokens create an opponent blockade", () => {
  const tokens = makeTokens();
  tokens.green[0].progress = 1;
  tokens.green[1].progress = 1;
  assert.equal(getOpponentBlockade(tokens, "red", 14), true);
});

test("exact final home is required", () => {
  const tokens = makeTokens();
  tokens.red[0].progress = 55;
  const moves = getValidMoves(tokens, "red", [3, 4]);
  assert.equal(moves.some((move) => move.tokenId === 0 && move.destination === 57), false);
  assert.equal(moves.some((move) => move.tokenId === 0 && move.destination === 57), false);
  const exact = getValidMoves(tokens, "red", [2, 1]);
  assert(exact.some((move) => move.tokenId === 0 && move.destination === 57));
});

test("opposite directions crossing does not capture", () => {
  const tokens = makeTokens();
  tokens.red[0].progress = 10;
  tokens.blue[0].progress = 3;
  const result = applyMove(tokens, "red", { tokenId: 0, dieIndexes: [0], destination: 11 });
  assert.equal(result.captured, false);
});

test("three consecutive doubles count is enforced", () => {
  assert.equal(getConsecutiveDoubleCount(0, true), 1);
  assert.equal(getConsecutiveDoubleCount(1, true), 2);
  assert.equal(getConsecutiveDoubleCount(2, true), 3);
  assert.equal(getConsecutiveDoubleCount(3, false), 0);
});
