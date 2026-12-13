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

const WIDTH = 800;
const HEIGHT = 500;
const LANES = [310, 400, 490];
const PLAYER_Y = 390;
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
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runRef = useRef<DeathBySpeedState | null>(null);
  const runIdRef = useRef<string | null>(null);
  const inputsRef = useRef<DeathBySpeedInput[]>([]);
  const pendingInputsRef = useRef(new Map<number, DeathBySpeedAction[]>());
  const phaseRef = useRef<Phase>("ready");
  const [phase, setPhase] = useState<Phase>("ready");
  const [rankedMode, setRankedMode] = useState(false);
  const [hud, setHud] = useState<Hud>({ score: 0, hits: 0, seals: 0, seconds: 90 });
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const [personalBest, setPersonalBest] = useState(initialBest);
  const [saveMessage, setSaveMessage] = useState("");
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
    if (phase !== "running") return;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    const state = runRef.current;
    if (!canvas || !context || !state) {
      setSaveMessage("Your browser could not start the game canvas.");
      changePhase("ready");
      return;
    }
    const drawingContext: CanvasRenderingContext2D = context;
    const gameState: DeathBySpeedState = state;

    let frame = 0;
    let previousTime = performance.now();
    let accumulator = 0;
    let roadOffset = 0;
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

    function draw() {
      drawingContext.clearRect(0, 0, WIDTH, HEIGHT);
      drawingContext.fillStyle = "#080909";
      drawingContext.fillRect(0, 0, WIDTH, HEIGHT);

      const speed = 210 + Math.min(310, gameState.tick * DEATH_BY_SPEED_TICK_MS / 260);
      roadOffset = (roadOffset + speed / 60) % 70;

      drawingContext.fillStyle = "#100e0e";
      drawingContext.beginPath();
      drawingContext.moveTo(240, 0);
      drawingContext.lineTo(560, 0);
      drawingContext.lineTo(680, HEIGHT);
      drawingContext.lineTo(120, HEIGHT);
      drawingContext.closePath();
      drawingContext.fill();

      drawingContext.strokeStyle = "rgba(185,163,106,.22)";
      drawingContext.lineWidth = 2;
      for (const x of [355, 445]) {
        drawingContext.beginPath();
        drawingContext.moveTo(400 + (x - 400) * 0.35, 0);
        drawingContext.lineTo(x, HEIGHT);
        drawingContext.stroke();
      }
      drawingContext.strokeStyle = "rgba(185,163,106,.13)";
      drawingContext.lineWidth = 1;
      for (let y = roadOffset - 70; y < HEIGHT; y += 70) {
        const progress = y / HEIGHT;
        const halfWidth = 70 + progress * 210;
        drawingContext.beginPath();
        drawingContext.moveTo(WIDTH / 2 - halfWidth, y);
        drawingContext.lineTo(WIDTH / 2 + halfWidth, y);
        drawingContext.stroke();
      }

      for (const pickup of gameState.pickups) {
        drawingContext.save();
        drawingContext.translate(LANES[pickup.lane], pickup.y);
        drawingContext.rotate(Math.PI / 4);
        drawingContext.fillStyle = "#d5b45f";
        drawingContext.shadowColor = "#e7c96d";
        drawingContext.shadowBlur = 18;
        drawingContext.fillRect(-9, -9, 18, 18);
        drawingContext.restore();
      }

      for (const hazard of gameState.hazards) {
        const x = LANES[hazard.lane];
        if (hazard.kind === "block") {
          drawingContext.fillStyle = "#9c3038";
          drawingContext.fillRect(x - 24, hazard.y - 22, 48, 44);
          drawingContext.strokeStyle = "#e37970";
          drawingContext.strokeRect(x - 24, hazard.y - 22, 48, 44);
        } else if (hazard.kind === "jump") {
          drawingContext.fillStyle = "#bc6238";
          drawingContext.fillRect(x - 34, hazard.y - 7, 68, 15);
          drawingContext.fillStyle = "#f3b26e";
          drawingContext.fillRect(x - 27, hazard.y - 16, 8, 9);
          drawingContext.fillRect(x + 19, hazard.y - 16, 8, 9);
        } else {
          drawingContext.fillStyle = "#725eb0";
          drawingContext.fillRect(x - 35, hazard.y - 25, 70, 13);
          drawingContext.fillRect(x - 29, hazard.y - 12, 9, 27);
          drawingContext.fillRect(x + 20, hazard.y - 12, 9, 27);
        }
      }

      const elapsedMs = gameState.tick * DEATH_BY_SPEED_TICK_MS;
      const jumping = gameState.action === "jump" && gameState.actionUntilMs > elapsedMs;
      const sliding = gameState.action === "slide" && gameState.actionUntilMs > elapsedMs;
      const playerX = LANES[gameState.lane];
      const playerY = PLAYER_Y - (jumping ? 27 : 0);
      drawingContext.fillStyle = elapsedMs - gameState.lastHitAtMs < 700 ? "#fff0ce" : "#dfc684";
      drawingContext.shadowColor = "#d4ad58";
      drawingContext.shadowBlur = 18;
      if (sliding) {
        drawingContext.fillRect(playerX - 18, playerY - 9, 36, 18);
      } else {
        drawingContext.fillRect(playerX - 13, playerY - 24, 26, 48);
      }
      drawingContext.shadowBlur = 0;

      drawingContext.fillStyle = "#c8b783";
      drawingContext.font = "12px Arial";
      drawingContext.fillText("← / → MOVE    ↑ JUMP    ↓ SLIDE", 20, HEIGHT - 18);
    }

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
        setSaveMessage(
          error instanceof Error ? error.message : "Could not verify this run.",
        );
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

      draw();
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
        <canvas
          aria-label="Three-lane runner. Use arrow keys or the controls below to dodge obstacles and collect seals."
          className="runner-canvas"
          height={HEIGHT}
          ref={canvasRef}
          width={WIDTH}
        />
        {phase !== "running" && (
          <div className="runner-overlay">
            {phase === "ready" ? (
              <>
                <span className="eyebrow">Survive the rush</span>
                <h3>Three lanes. Three hits. No mercy.</h3>
                <p>Dodge red blocks, jump orange barriers, slide under violet gates, and collect seals.</p>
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
                <button className="button" onClick={() => void startRun()}>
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
                  disabled={saveMessage === "Verifying your run…"}
                  onClick={() => void startRun()}
                >
                  Run again
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="runner-controls" aria-label="Touch controls">
        <button aria-label="Move left" onClick={() => recordInput("left")}>←</button>
        <button aria-label="Jump" onClick={() => recordInput("jump")}>JUMP</button>
        <button aria-label="Slide" onClick={() => recordInput("slide")}>SLIDE</button>
        <button aria-label="Move right" onClick={() => recordInput("right")}>→</button>
      </div>
      <p className="runner-help">
        Move with ← / → or A / D. Jump with ↑ / Space. Slide with ↓ / S. Runs end after three hits or 90 seconds.
        Results are replay-verified before they count on the seasonal board.
      </p>
    </section>
  );
}
