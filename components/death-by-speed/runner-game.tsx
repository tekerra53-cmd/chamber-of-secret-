"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  startDeathBySpeedRun,
  finishDeathBySpeedRun,
  publishDeathBySpeedResult,
} from "@/app/games/death-by-speed/actions";
import {
  createDeathBySpeedState,
  DEATH_BY_SPEED_MAX_HITS,
  DEATH_BY_SPEED_MAX_INPUTS,
  DEATH_BY_SPEED_MAX_TICKS,
  DEATH_BY_SPEED_TICK_MS,
  stepDeathBySpeed,
  type DeathBySpeedAction,
  type DeathBySpeedInput,
  type DeathBySpeedState,
} from "@/lib/death-by-speed-engine";
import {
  createDeathBySpeedRenderer,
  RUNNER_BOARDS,
  RUNNER_CHARACTERS,
  type RunnerBoardId,
  type RunnerCharacterId,
} from "./runner-3d-scene";

const RUN_LIMIT_MS = DEATH_BY_SPEED_MAX_TICKS * DEATH_BY_SPEED_TICK_MS;

type Hud = { score: number; hits: number; seals: number; seconds: number };
type Phase = "ready" | "starting" | "running" | "paused" | "impact" | "finished";

export function RunnerGame({
  seasonName,
  initialBest,
  rankedAvailable,
  seasonId,
}: {
  seasonName: string;
  initialBest: number;
  rankedAvailable: boolean;
  seasonId: string | null;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const runRef = useRef<DeathBySpeedState | null>(null);
  const runIdRef = useRef<string | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const appearanceRef = useRef<{
    character: RunnerCharacterId;
    board: RunnerBoardId;
  }>({
    character: RUNNER_CHARACTERS[0].id,
    board: RUNNER_BOARDS[0].id,
  });
  const inputsRef = useRef<DeathBySpeedInput[]>([]);
  const pendingInputsRef = useRef(new Map<number, DeathBySpeedAction[]>());
  const swipeStartRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const phaseRef = useRef<Phase>("ready");
  const [phase, setPhase] = useState<Phase>("ready");
  const [rankedMode, setRankedMode] = useState(false);
  const [selectedCharacter, setSelectedCharacter] = useState<RunnerCharacterId>(
    RUNNER_CHARACTERS[0].id,
  );
  const [selectedBoard, setSelectedBoard] = useState<RunnerBoardId>(RUNNER_BOARDS[0].id);
  const [hud, setHud] = useState<Hud>({ score: 0, hits: 0, seals: 0, seconds: 90 });
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const [personalBest, setPersonalBest] = useState(initialBest);
  const [saveMessage, setSaveMessage] = useState("");
  const [shareMessage, setShareMessage] = useState("");
  const [sharingResult, setSharingResult] = useState(false);
  const [rendererReady, setRendererReady] = useState(false);
  const [rendererError, setRendererError] = useState("");
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isImmersive, setIsImmersive] = useState(false);
  const [fullscreenError, setFullscreenError] = useState("");
  const router = useRouter();

  function changePhase(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function chooseCharacter(character: RunnerCharacterId) {
    appearanceRef.current.character = character;
    setSelectedCharacter(character);
  }

  function chooseBoard(board: RunnerBoardId) {
    appearanceRef.current.board = board;
    setSelectedBoard(board);
  }

  async function shareVerifiedResult() {
    if (!seasonId || sharingResult) return;
    setSharingResult(true);
    setShareMessage("");
    try {
      await publishDeathBySpeedResult(seasonId);
      setShareMessage("Verified score shared with your friends.");
    } catch (error) {
      setShareMessage(error instanceof Error ? error.message : "Could not share this score.");
    } finally {
      setSharingResult(false);
    }
  }

  function recordInput(action: DeathBySpeedAction) {
    const state = runRef.current;
    if (
      !state ||
      state.finished ||
      phaseRef.current !== "running" ||
      inputsRef.current.length >= DEATH_BY_SPEED_MAX_INPUTS
    ) {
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
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    changePhase("starting");
    setSaveMessage("");
    setShareMessage("");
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

  async function toggleFullscreen() {
    const panel = panelRef.current;
    if (!panel) return;
    setFullscreenError("");
    if (isImmersive && document.fullscreenElement !== panel) {
      setIsImmersive(false);
      return;
    }
    if (!fullscreenSupported) {
      setIsImmersive((current) => !current);
      return;
    }
    try {
      if (document.fullscreenElement === panel) {
        await document.exitFullscreen();
      } else {
        if (document.fullscreenElement) await document.exitFullscreen();
        await panel.requestFullscreen();
      }
    } catch (error) {
      setFullscreenError(
        error instanceof Error ? error.message : "Could not switch to full screen.",
      );
      setIsImmersive(true);
    }
  }

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const updateFullscreen = () => {
      setIsFullscreen(document.fullscreenElement === panel);
    };
    setFullscreenSupported(
      document.fullscreenEnabled && typeof panel.requestFullscreen === "function",
    );
    updateFullscreen();
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);

  useEffect(() => {
    if (!isImmersive) return;
    const exitImmersive = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsImmersive(false);
    };
    window.addEventListener("keydown", exitImmersive);
    return () => window.removeEventListener("keydown", exitImmersive);
  }, [isImmersive]);

  useEffect(() => {
    if (phase !== "paused") return;
    const resumeWithKeyboard = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "p" && event.key !== "Escape") return;
      event.preventDefault();
      changePhase("running");
    };
    window.addEventListener("keydown", resumeWithKeyboard);
    return () => window.removeEventListener("keydown", resumeWithKeyboard);
  }, [phase]);

  useEffect(
    () => () => {
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
    },
    [],
  );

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
      renderer?.render(
        runRef.current ?? previewState,
        now,
        appearanceRef.current.character,
        appearanceRef.current.board,
      );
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
      if (key === "p") {
        event.preventDefault();
        changePhase("paused");
        return;
      }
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
        if (gameState.hits > 0) {
          setHud({
            score: gameState.score,
            hits: gameState.hits,
            seals: gameState.seals,
            seconds: Math.ceil(
              (RUN_LIMIT_MS - gameState.tick * DEATH_BY_SPEED_TICK_MS) / 1000,
            ),
          });
          changePhase("impact");
          finishTimerRef.current = window.setTimeout(() => {
            finishTimerRef.current = null;
            void verifyRun();
          }, 950);
        } else {
          void verifyRun();
        }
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
    <section
      ref={panelRef}
      className={`runner-panel${isImmersive ? " is-immersive" : ""}`}
      aria-label="Death by Speed arcade game"
    >
      <div className="runner-heading">
        <div>
          <span className="eyebrow">{seasonName}</span>
          <h2>OmoPlay Rush</h2>
        </div>
        <div className="runner-hud" aria-live="polite">
          <span>Score <strong>{finalScore ?? hud.score}</strong></span>
          <span>Seals <strong>{hud.seals}</strong></span>
          <span>Hits <strong>{hud.hits}/{DEATH_BY_SPEED_MAX_HITS}</strong></span>
          <span>
            Time <strong>{Math.floor(hud.seconds / 60)}:{(hud.seconds % 60).toString().padStart(2, "0")}</strong>
          </span>
          <span>{rankedMode ? "Season best" : "Practice best"} <strong>{personalBest}</strong></span>
        </div>
      </div>

      <div className="runner-stage">
        <button
          aria-label={isFullscreen || isImmersive ? "Exit full screen" : "Enter full screen"}
          className="runner-fullscreen-button"
          onClick={() => void toggleFullscreen()}
          type="button"
        >
          {isFullscreen || isImmersive ? "Exit full screen" : "Full screen"}
        </button>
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
        {fullscreenError && <p className="runner-fullscreen-error" role="status">{fullscreenError}</p>}
        {phase === "impact" && (
          <div className="runner-impact-overlay" role="alert">
            <strong>HIT! RUN OVER</strong>
            <span>One collision ends the run.</span>
          </div>
        )}
        {phase === "paused" && (
          <div className="runner-pause-overlay" role="dialog" aria-modal="true" aria-label="Game paused">
            <span className="eyebrow">Run paused</span>
            <h3>Catch your breath.</h3>
            <p>
              Your game timer is stopped. Press P or Escape to resume.
              {rankedMode && " Ranked runs expire after 10 minutes."}
            </p>
            <button className="button" onClick={() => changePhase("running")} type="button">
              Resume run
            </button>
          </div>
        )}
        {phase !== "running" && phase !== "paused" && phase !== "impact" && (
          <div className="runner-overlay">
            {phase === "ready" ? (
              <>
                <span className="eyebrow">Survive the rush</span>
                <h3>Three lanes. One hit ends the run.</h3>
                <p>Dodge red blocks by changing lanes. Jump orange barriers. Slide under blue gates.</p>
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
                {rankedMode && seasonId && finalScore !== null && saveMessage === "Verified season best saved." && (
                  <div className="runner-result-share">
                    <button
                      className="button-secondary"
                      disabled={sharingResult || shareMessage === "Verified score shared with your friends."}
                      onClick={() => void shareVerifiedResult()}
                      type="button"
                    >
                      {sharingResult
                        ? "Sharing..."
                        : shareMessage === "Verified score shared with your friends."
                          ? "Score shared"
                          : "Share verified best"}
                    </button>
                    {shareMessage && <small role="status">{shareMessage}</small>}
                  </div>
                )}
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
        {phase === "running" && (
          <button
            aria-label="Pause run"
            className="runner-pause-button"
            onClick={() => changePhase("paused")}
            type="button"
          >
            Pause
          </button>
        )}
      </div>

      {(phase === "ready" || phase === "finished") && (
        <div className="runner-loadout">
          <div className="runner-loadout-group">
            <span className="runner-loadout-label">Choose your runner</span>
            <div className="runner-loadout-options" role="group" aria-label="Choose your runner">
              {RUNNER_CHARACTERS.map((character) => (
                <button
                  aria-pressed={selectedCharacter === character.id}
                  className={`runner-choice${selectedCharacter === character.id ? " selected" : ""}`}
                  key={character.id}
                  onClick={() => chooseCharacter(character.id)}
                  type="button"
                >
                  <i className="runner-choice-swatch" style={{ backgroundColor: character.outfit }} />
                  <span>{character.name}<small>{character.title}</small></span>
                </button>
              ))}
            </div>
          </div>
          <div className="runner-loadout-group">
            <span className="runner-loadout-label">Choose your snowboard</span>
            <div className="runner-loadout-options" role="group" aria-label="Choose your snowboard">
              {RUNNER_BOARDS.map((board) => (
                <button
                  aria-pressed={selectedBoard === board.id}
                  className={`runner-choice runner-board-choice${selectedBoard === board.id ? " selected" : ""}`}
                  key={board.id}
                  onClick={() => chooseBoard(board.id)}
                  type="button"
                >
                  <i
                    className="runner-board-swatch"
                    style={{ backgroundColor: board.color, borderColor: board.accent }}
                  />
                  <span>{board.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="runner-hazard-guide" aria-label="Obstacle guide">
        <span><i className="runner-hazard-dot dodge" />RED BLOCK <strong>DODGE</strong></span>
        <span><i className="runner-hazard-dot jump" />ORANGE BARRIER <strong>JUMP</strong></span>
        <span><i className="runner-hazard-dot slide" />BLUE GATE <strong>SLIDE</strong></span>
        <span className="runner-hazard-rule">Any collision ends the run.</span>
      </div>
      <div className="runner-swipe-hint">
        <span>SWIPE</span>
        <strong>← →</strong> change lanes
        <strong>↑</strong> jump
        <strong>↓</strong> slide
      </div>
      <p className="runner-help">
        Phone: swipe on the game screen. Keyboard: ← / → or A / D to move, ↑ / Space to jump, ↓ / S to slide.
        Press P to pause.
        One collision ends the run; otherwise survive for 90 seconds.
        Results are replay-verified before they count on the seasonal board.
      </p>
    </section>
  );
}
