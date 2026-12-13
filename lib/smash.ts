import type { createServerSupabase } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createServerSupabase>>;

export type SmashChoice = "smash" | "pass";

export interface SmashFeedback {
  choice: SmashChoice;
  text: string;
}

export interface SmashEntry {
  id: string;
  media_url: string;
  media_type: "photo" | "video";
  caption: string;
  is_visible: boolean;
  created_at: string;
  smashCount: number;
  passCount: number;
  totalVotes: number;
  smashPercent: number;
  myVote: SmashChoice | null;
  myFeedback: string;
  feedback: SmashFeedback[];
}

export interface SmashRound {
  season: {
    id: string;
    name: string;
    starts_at: string;
    ends_at: string;
    voting_opens_at: string;
    voting_closes_at: string;
  } | null;
  pollStatus: "none" | "scheduled" | "open" | "closed";
  serverNow: string;
  entries: SmashEntry[];
  leaderId: string | null;
  winnerIds: string[];
}

function rankKey(entry: SmashEntry) {
  return [entry.smashCount, entry.smashPercent, entry.totalVotes];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSmashChoice(value: unknown): value is SmashChoice {
  return value === "smash" || value === "pass";
}

function parseFeedback(value: unknown): SmashFeedback[] {
  if (!Array.isArray(value)) throw new Error("Could not read anonymous Smash or Pass feedback");
  return value.map((item) => {
    if (
      !isRecord(item) ||
      !isSmashChoice(item.choice) ||
      typeof item.text !== "string"
    ) {
      throw new Error("Could not read anonymous Smash or Pass feedback");
    }
    return { choice: item.choice, text: item.text };
  });
}

function parseVoteSummary(value: unknown) {
  if (!isRecord(value) || typeof value.entry_id !== "string") {
    throw new Error("Could not read Smash or Pass vote totals");
  }
  const smashCount = Number(value.smash_count);
  const passCount = Number(value.pass_count);
  if (
    !Number.isSafeInteger(smashCount) ||
    smashCount < 0 ||
    !Number.isSafeInteger(passCount) ||
    passCount < 0
  ) {
    throw new Error("Could not read Smash or Pass vote totals");
  }
  const myVote = value.my_vote;
  if (myVote !== null && !isSmashChoice(myVote)) {
    throw new Error("Could not read your Smash or Pass vote");
  }
  const myFeedback = value.my_feedback;
  if (myFeedback !== null && typeof myFeedback !== "string") {
    throw new Error("Could not read your Smash or Pass feedback");
  }
  return {
    entryId: value.entry_id,
    smashCount,
    passCount,
    myVote,
    myFeedback: myFeedback ?? "",
    feedback: parseFeedback(value.feedback),
  };
}

export function compareSmashEntries(a: SmashEntry, b: SmashEntry) {
  const ka = rankKey(a);
  const kb = rankKey(b);
  for (let i = 0; i < ka.length; i += 1) {
    if (kb[i] !== ka[i]) return kb[i] - ka[i];
  }
  return a.created_at.localeCompare(b.created_at);
}

export async function fetchSmashRound(
  supabase: Supabase,
  seasonId?: string,
): Promise<SmashRound> {
  const now = new Date();
  const serverNow = now.toISOString();
  let seasonQuery = supabase
    .from("seasons")
    .select("id,name,starts_at,ends_at,voting_opens_at,voting_closes_at");
  seasonQuery = seasonId
    ? seasonQuery.eq("id", seasonId)
    : seasonQuery.is("archived_at", null);
  const { data: season, error: seasonError } = await seasonQuery.maybeSingle();
  if (seasonError) throw new Error("Could not load the open season");
  if (!season) {
    return {
      season: null,
      pollStatus: "none",
      serverNow,
      entries: [],
      leaderId: null,
      winnerIds: [],
    };
  }
  const pollStatus =
    now.getTime() < new Date(season.voting_opens_at).getTime()
      ? "scheduled"
      : now.getTime() < new Date(season.voting_closes_at).getTime()
        ? "open"
        : "closed";

  const { data: entryRows, error: entriesError } = await supabase
    .from("smash_entries")
    .select("id,media_url,media_type,caption,is_visible,created_at")
    .eq("season_id", season.id)
    .eq("is_visible", true)
    .order("created_at", { ascending: true });
  if (entriesError) {
    throw new Error(
      "Could not load Smash or Pass. Check the smash_or_pass migration has been applied.",
    );
  }

  const entries = entryRows ?? [];
  if (!entries.length) {
    return { season, pollStatus, serverNow, entries: [], leaderId: null, winnerIds: [] };
  }

  const entryIds = entries.map((entry) => entry.id);
  const { data: voteRows, error: votesError } = await supabase.rpc(
    "get_smash_vote_summary",
    { p_entry_ids: entryIds },
  );
  if (votesError) throw new Error("Could not load Smash or Pass votes");
  if (!Array.isArray(voteRows)) throw new Error("Could not read Smash or Pass vote totals");

  const stats = new Map<string, {
    smash: number;
    pass: number;
    mine: SmashChoice | null;
    myFeedback: string;
    feedback: SmashFeedback[];
  }>();
  for (const entry of entries) {
    stats.set(entry.id, { smash: 0, pass: 0, mine: null, myFeedback: "", feedback: [] });
  }
  for (const rawRow of voteRows) {
    const row = parseVoteSummary(rawRow);
    const stat = stats.get(row.entryId);
    if (!stat) throw new Error("Received vote totals for an unexpected gallery card");
    stat.smash = row.smashCount;
    stat.pass = row.passCount;
    stat.mine = row.myVote;
    stat.myFeedback = row.myFeedback;
    stat.feedback = row.feedback;
  }

  const mapped: SmashEntry[] = entries.map((entry) => {
    const stat = stats.get(entry.id);
    if (!stat) throw new Error("Could not map Smash or Pass votes");
    const total = stat.smash + stat.pass;
    return {
      id: entry.id,
      media_url: entry.media_url,
      media_type: entry.media_type as "photo" | "video",
      caption: entry.caption,
      is_visible: entry.is_visible,
      created_at: entry.created_at,
      smashCount: stat.smash,
      passCount: stat.pass,
      totalVotes: total,
      smashPercent: total ? Math.round((stat.smash / total) * 100) : 0,
      myVote: stat.mine,
      myFeedback: stat.myFeedback,
      feedback: stat.feedback,
    };
  });

  const ranked = [...mapped].filter((entry) => entry.is_visible && entry.totalVotes > 0);
  ranked.sort(compareSmashEntries);
  const highestSmashCount = Math.max(0, ...mapped.map((entry) => entry.smashCount));
  const winnerIds =
    pollStatus === "closed" && highestSmashCount > 0
      ? mapped
          .filter((entry) => entry.is_visible && entry.smashCount === highestSmashCount)
          .map((entry) => entry.id)
      : [];

  return {
    season,
    pollStatus,
    serverNow,
    entries: mapped,
    leaderId: ranked[0]?.id ?? null,
    winnerIds,
  };
}
