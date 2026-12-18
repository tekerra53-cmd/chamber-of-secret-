"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireApprovedMember } from "@/lib/require-member";
import {
  createDeathBySpeedState,
  DEATH_BY_SPEED_MAX_INPUTS,
  DEATH_BY_SPEED_MAX_TICKS,
  deathBySpeedDuration,
  stepDeathBySpeed,
  type DeathBySpeedAction,
  type DeathBySpeedInput,
} from "@/lib/death-by-speed-engine";
import { createAdminSupabase } from "@/lib/supabase/admin";

const actionSchema = z.enum(["left", "right", "jump", "slide"]);
const RUN_EXPIRY_MS = 10 * 60 * 1000;
const runInputSchema = z.object({
  tick: z.number().int().min(1).max(DEATH_BY_SPEED_MAX_TICKS),
  action: actionSchema,
});
const runIdSchema = z.string().uuid();

export async function startDeathBySpeedRun() {
  const { supabase, user } = await requireApprovedMember("death-by-speed.start", 20);
  const now = new Date().toISOString();
  const { data: season, error: seasonError } = await supabase
    .from("seasons")
    .select("id")
    .is("archived_at", null)
    .lte("starts_at", now)
    .gt("ends_at", now)
    .maybeSingle();
  if (seasonError) throw new Error("Could not check the current game season");
  if (!season) throw new Error("There is no active Death by Speed season");

  const admin = createAdminSupabase();
  const { data: personalBest, error: personalBestError } = await admin
    .from("death_by_speed_scores")
    .select("best_score")
    .eq("season_id", season.id)
    .eq("user_id", user.id)
    .not("verified_at", "is", null)
    .maybeSingle();
  if (personalBestError) {
    throw new Error("Ranked score storage is unavailable. Apply the Death by Speed migrations first.");
  }

  const { data: activeRuns, error: activeRunsError } = await admin
    .from("death_by_speed_runs")
    .select("id")
    .eq("user_id", user.id)
    .eq("status", "running")
    .gt("expires_at", now)
    .limit(1);
  if (activeRunsError) throw new Error("Could not check for an active game run");
  if (activeRuns?.length) throw new Error("Finish or wait for your current run before starting another");

  const { error: expireError } = await admin
    .from("death_by_speed_runs")
    .update({ status: "expired" })
    .eq("user_id", user.id)
    .eq("status", "running")
    .lte("expires_at", now);
  if (expireError) throw new Error("Could not clear an expired game run");

  const { data: run, error: runError } = await admin
    .from("death_by_speed_runs")
    .insert({
      season_id: season.id,
      user_id: user.id,
      seed: randomInt(1, 2_147_483_647),
      expires_at: new Date(Date.now() + RUN_EXPIRY_MS).toISOString(),
    })
    .select("id,seed")
    .single();
  if (runError || !run) {
    console.error("Could not start Death by Speed run", runError?.message);
    throw new Error("Could not start a Death by Speed run");
  }
  return { runId: run.id, seed: run.seed, bestScore: personalBest?.best_score ?? 0 };
}

const finishInputSchema = z.object({
  runId: runIdSchema,
  inputs: z.array(runInputSchema).max(DEATH_BY_SPEED_MAX_INPUTS),
});

export async function finishDeathBySpeedRun(input: {
  runId: string;
  inputs: DeathBySpeedInput[];
}) {
  const parsed = finishInputSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid Death by Speed replay");
  const { supabase, user } = await requireApprovedMember("death-by-speed.finish", 40);
  const admin = createAdminSupabase();
  const { data: run, error: runError } = await admin
    .from("death_by_speed_runs")
    .select("id,season_id,user_id,seed,started_at,expires_at,status")
    .eq("id", parsed.data.runId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (runError || !run) throw new Error("Death by Speed run was not found");
  if (run.status !== "running") throw new Error("This Death by Speed run has already been used");

  const now = Date.now();
  if (new Date(run.expires_at).getTime() <= now) {
    throw new Error("This Death by Speed run expired. Start a new run.");
  }
  if (new Date(run.started_at).getTime() > now + 1000) {
    throw new Error("Death by Speed run start time is invalid");
  }

  let previousTick = 0;
  let actionsAtTick = 0;
  for (const event of parsed.data.inputs) {
    if (event.tick < previousTick) throw new Error("Death by Speed replay is out of order");
    actionsAtTick = event.tick === previousTick ? actionsAtTick + 1 : 1;
    if (actionsAtTick > 8) throw new Error("Too many controls in one game frame");
    previousTick = event.tick;
  }

  const replay = createDeathBySpeedState(run.seed);
  let inputIndex = 0;
  while (!replay.finished && replay.tick < DEATH_BY_SPEED_MAX_TICKS) {
    const tick = replay.tick + 1;
    const actions: DeathBySpeedAction[] = [];
    while (parsed.data.inputs[inputIndex]?.tick === tick) {
      actions.push(parsed.data.inputs[inputIndex].action);
      inputIndex += 1;
    }
    stepDeathBySpeed(replay, actions);
  }
  if (!replay.finished || inputIndex !== parsed.data.inputs.length) {
    throw new Error("Death by Speed replay did not finish according to the game rules");
  }

  const durationMs = deathBySpeedDuration(replay);
  if (now - new Date(run.started_at).getTime() + 2000 < durationMs) {
    throw new Error("Death by Speed run was submitted too quickly");
  }

  const { data: bestScore, error: saveError } = await admin.rpc(
    "complete_death_by_speed_run",
    {
      p_run_id: run.id,
      p_user_id: user.id,
      p_score: replay.score,
      p_seals: replay.seals,
      p_dodges: replay.dodges,
      p_duration_ms: durationMs,
      p_input_log: parsed.data.inputs,
    },
  );
  if (saveError || typeof bestScore !== "number" || !Number.isSafeInteger(bestScore)) {
    console.error(
      "Could not save verified Death by Speed run",
      saveError?.message ?? "Invalid saved score",
    );
    throw new Error("Could not save your verified Death by Speed score");
  }

  revalidatePath("/games/death-by-speed");
  revalidatePath("/games/death-by-speed/leaderboard");
  revalidatePath("/games/death-by-speed/history");
  return { score: replay.score, bestScore, seals: replay.seals, dodges: replay.dodges };
}

export async function publishDeathBySpeedResult(seasonId: string) {
  const parsedSeasonId = runIdSchema.safeParse(seasonId);
  if (!parsedSeasonId.success) throw new Error("Invalid season");
  const { supabase } = await requireApprovedMember("death-by-speed.share", 10);
  const { error } = await supabase.rpc("publish_death_by_speed_result", {
    p_season_id: parsedSeasonId.data,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard");
  revalidatePath("/games/death-by-speed");
}
