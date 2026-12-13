"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  startDeathBySpeedRun,
  finishDeathBySpeedRun,
} from "@/app/games/death-by-speed/actions";
import {
  createDeathBySpeedState,
  DEATH_BY_SPEED_MAX_INPUTS,
  DEATH_BY_SPEED_MAX_TICKS,
  DEATH_BY_SPEED_TICK_MS,
  stepDeathBySpeed,
  type DeathBySpeedAction,
  type DeathBySpeedInput,
  type DeathBySpeedState,
} from "@/lib/death-by-speed-engine";
import { createDeathBySpeedRenderer } from "./runner-3d-scene";

const RUN_LIMIT_MS = DEATH_BY_SPEED_MAX_TICKS * DEATH_BY_SPEED_TICK_MS;

type Hud = { score: number; hits: number; seals: number; seconds: number };
type Phase = "ready" | "starting" | "running" | "finished";

export function RunnerGame({
  seasonName,
  initialBest,
  rankedAvailable,
}: {
  seasonName: string;
  initialBest: number;
  rankedAvailable: boolean;
}) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const runRef = useRef<DeathBySpeedState | null>(null);
  const runIdRef = useRef<string | null>(null);
  const inputsRef = useRef<DeathBySpeedInput[]>([]);
  const pendingInputsRef = useRef(new Map<number, DeathBySpeedAction[]>());
  const swipeStartRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const phaseRef = useRef<Phase>("ready");
  const [phase, setPhase] = useState<Phase>("ready");
  const [rankedMode, setRankedMode] = useState(false);
  const [hud, setHud] = useState<Hud>({ score: 0, hits: 0, seals: 0, seconds: 90 });
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const [personalBest, setPersonalBest] = useState(initialBest);
  const [saveMessage, setSaveMessage] = useState("");
  const [rendererReady, setRendererReady] = useState(false);
  const [rendererError, setRendererError] = useState("");
  const router = useRouter();

  function changePhase(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function recordInput(action: DeathBySpeedAction) {
    const state = runRef.current;
    if (!state || phaseRef.current !== "running" || inputsRef.current.length >= DEATH_BY_SPEED_MAX_INPUTS) {
      return;
    }
    const tick = state.tick + 1;
    const input = { tick, action };
    inputsRef.current.push(input);
    const pending = pendingInputsRef.current.get(tick) ?? [];
    pending.push(action);
    pendingInputsRef.current.set(tick, pending);
  }

  function handleSwipeStart(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" || phaseRef.current !== "running") return;
    event.preventDefault();
    swipeStartRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleSwipeEnd(event: React.PointerEvent<HTMLDivElement>) {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || start.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    const threshold = Math.max(28, event.currentTarget.clientWidth * 0.07);
    if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < threshold) return;
    if (Math.abs(deltaX) > Math.abs(deltaY)) {
      recordInput(deltaX < 0 ? "left" : "right");
    } else {
      recordInput(deltaY < 0 ? "jump" : "slide");
    }
  }

  async function startRun() {
    changePhase("starting");
    setSaveMessage("");
    setFinalScore(null);
    try {
      let seed: number;
      if (rankedMode) {
        const run = await startDeathBySpeedRun();
        runIdRef.current = run.runId;
        seed = run.seed;
        setPersonalBest(run.bestScore);
      } else {
        runIdRef.current = null;
        const seedBuffer = new Uint32Array(1);
        window.crypto.getRandomValues(seedBuffer);
        seed = seedBuffer[0] || 1;
      }
      runRef.current = createDeathBySpeedState(seed);
      inputsRef.current = [];
      pendingInputsRef.current = new Map();
      setHud({ score: 0, hits: 0, seals: 0, seconds: 90 });
      changePhase("running");
    } catch (error) {
      setSaveMessage(error instanceof Error ? error.message : "Could not start a run.");
      changePhase("ready");
    }
  }

  useEffect(() => {
    const sceneElement = sceneRef.current;
    if (!sceneElement) return;

    let renderer: ReturnType<typeof createDeathBySpeedRenderer> | null = null;
    let frame = 0;
    try {
      renderer = createDeathBySpeedRenderer(sceneElement);
    } catch (error) {
      setRendererError(
        error instanceof Error
          ? `3D graphics could not start: ${error.message}`
          : "3D graphics could not start on this device.",
      );
      return;
    }

    setRendererReady(true);
    const previewState = createDeathBySpeedState(1);
    const renderFrame = (now: number) => {
      renderer?.render(runRef.current ?? previewState, now);
      frame = requestAnimationFrame(renderFrame);
    };
    frame = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(frame);
      renderer?.dispose();
    };
  }, []);

  useEffect(() => {
    if (phase !== "running") return;
    const gameState = runRef.current;
    if (!gameState) {
      setSaveMessage("Could not read the active run state.");
      changePhase("ready");
      return;
    }

    let frame = 0;
    let previousTime = performance.now();
    let accumulator = 0;
    let lastHudTick = -1;

    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(key)) {
        event.preventDefault();
      }
      if (event.repeat) return;
      if (key === "arrowleft" || key === "a") recordInput("left");
      if (key === "arrowright" || key === "d") recordInput("right");
      if (key === "arrowup" || key === " ") recordInput("jump");
      if (key === "arrowdown" || key === "s") recordInput("slide");
    };

    async function verifyRun() {
      const completedRun = runRef.current;
      if (!rankedMode) {
        if (!completedRun) {
          setSaveMessage("Could not read the completed practice run.");
          changePhase("finished");
          return;
        }
        changePhase("finished");
        setFinalScore(completedRun.score);
        setPersonalBest((current) => Math.max(current, completedRun.score));
        setHud((current) => ({
          ...current,
          score: completedRun.score,
          hits: completedRun.hits,
          seals: completedRun.seals,
        }));
        setSaveMessage("Practice score only. It is not included in season standings.");
        return;
      }
      const runId = runIdRef.current;
      if (!runId) {
        setSaveMessage("This run has no server-issued game ID and cannot be ranked.");
        changePhase("finished");
        return;
      }
      changePhase("finished");
      setSaveMessage("Verifying your run…");
      try {
        const result = await finishDeathBySpeedRun({
          runId,
          inputs: inputsRef.current,
        });
        setFinalScore(result.score);
        setPersonalBest(result.bestScore);
        setHud((current) => ({
          ...current,
          seals: result.seals,
          score: result.score,
        }));
        setSaveMessage("Verified season best saved.");
        router.refresh();
      } catch (error) {
        setSaveMessage(error instanceof Error ? error.message : "Could not verify this run.");
      }
    }

    const tick = (now: number) => {
      accumulator += Math.min(250, Math.max(0, now - previousTime));
      previousTime = now;
      let steps = 0;
      while (
        accumulator >= DEATH_BY_SPEED_TICK_MS &&
        steps < 15 &&
        !gameState.finished
      ) {
        const nextTick = gameState.tick + 1;
        const inputs = pendingInputsRef.current.get(nextTick) ?? [];
        pendingInputsRef.current.delete(nextTick);
        stepDeathBySpeed(gameState, inputs);
        accumulator -= DEATH_BY_SPEED_TICK_MS;
        steps += 1;
      }

      const hudTick = Math.floor(gameState.tick / 12);
      if (hudTick !== lastHudTick) {
        lastHudTick = hudTick;
        const elapsedMs = gameState.tick * DEATH_BY_SPEED_TICK_MS;
        setHud({
          score: gameState.score,
          hits: gameState.hits,
          seals: gameState.seals,
          seconds: Math.ceil((RUN_LIMIT_MS - elapsedMs) / 1000),
        });
      }

      if (gameState.finished) {
        void verifyRun();
        return;
      }
      frame = requestAnimationFrame(tick);
    };

    window.addEventListener("keydown", onKeyDown);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [phase, rankedMode, router]);

  return (
    <section className="runner-panel" aria-label="Death by Speed arcade game">
      <div className="runner-heading">
        <div>
          <span className="eyebrow">{seasonName}</span>
          <h2>Chamber Rush</h2>
        </div>
        <div className="runner-hud" aria-live="polite">
          <span>Score <strong>{finalScore ?? hud.score}</strong></span>
          <span>Seals <strong>{hud.seals}</strong></span>
          <span>Hits <strong>{hud.hits}/3</strong></span>
          <span>
            Time <strong>{Math.floor(hud.seconds / 60)}:{(hud.seconds % 60).toString().padStart(2, "0")}</strong>
          </span>
          <span>{rankedMode ? "Season best" : "Practice best"} <strong>{personalBest}</strong></span>
        </div>
      </div>

      <div className="runner-stage">
        <div
          aria-label="Three-dimensional endless runner. Swipe left or right to change lanes, swipe up to jump, and swipe down to slide. Keyboard controls are also available."
          className="runner-canvas"
          onPointerCancel={() => {
            swipeStartRef.current = null;
          }}
          onPointerDown={handleSwipeStart}
          onPointerUp={handleSwipeEnd}
          ref={sceneRef}
          role="application"
          tabIndex={0}
        />
        {rendererError && <p className="runner-renderer-error" role="alert">{rendererError}</p>}
        {phase !== "running" && (
          <div className="runner-overlay">
            {phase === "ready" ? (
              <>
                <span className="eyebrow">Survive the rush</span>
                <h3>Three lanes. Three hits. No mercy.</h3>
                <p>Dodge stone traps, leap fallen barriers, duck under temple gates, and collect seals.</p>
                <div className="runner-mode-picker" role="group" aria-label="Run type">
                  <button
                    className={!rankedMode ? "selected" : ""}
                    onClick={() => setRankedMode(false)}
                    type="button"
                  >
                    Practice
                  </button>
                  {rankedAvailable && (
                    <button
                      className={rankedMode ? "selected" : ""}
                      onClick={() => setRankedMode(true)}
                      type="button"
                    >
                      Ranked season run
                    </button>
                  )}
                </div>
                {saveMessage && <p className="runner-save-message" role="status">{saveMessage}</p>}
                <button
                  className="button"
                  disabled={!rendererReady}
                  onClick={() => void startRun()}
                >
                  {rankedMode ? "Start ranked run" : "Start practice run"}
                </button>
              </>
            ) : phase === "starting" ? (
              <>
                <span className="eyebrow">Preparing track</span>
                <p>Requesting your server-issued run…</p>
              </>
            ) : (
              <>
                <span className="eyebrow">Run complete</span>
                <h3>{finalScore === null ? "Checking your run…" : `${finalScore.toLocaleString()} points`}</h3>
                <p>
                  {hud.seals} seals · {hud.hits} hits · {rankedMode ? "season" : "practice"} best{" "}
                  {personalBest.toLocaleString()}
                </p>
                <p className="runner-save-message" role="status">{saveMessage}</p>
                <button
                  className="button"
                  disabled={saveMessage === "Verifying your run…" || !rendererReady}
                  onClick={() => void startRun()}
                >
                  Run again
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="runner-swipe-hint">
        <span>SWIPE</span>
        <strong>← →</strong> change lanes
        <strong>↑</strong> jump
        <strong>↓</strong> slide
      </div>
      <p className="runner-help">
        Phone: swipe on the game screen. Keyboard: ← / → or A / D to move, ↑ / Space to jump, ↓ / S to slide.
        Runs end after three hits or 90 seconds.
        Results are replay-verified before they count on the seasonal board.
      </p>
    </section>
  );
}
