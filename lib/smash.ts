import type { createServerSupabase } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createServerSupabase>>;

export type SmashChoice = "smash" | "pass";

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
}

export interface SmashRound {
  season: { id: string; name: string; starts_at: string; ends_at: string } | null;
  entries: SmashEntry[];
  leaderId: string | null;
}

function rankKey(entry: SmashEntry) {
  return [entry.smashPercent, entry.smashCount, entry.totalVotes];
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
  currentUserId: string,
): Promise<SmashRound> {
  const { data: season, error: seasonError } = await supabase
    .from("seasons")
    .select("id,name,starts_at,ends_at")
    .is("archived_at", null)
    .maybeSingle();
  if (seasonError) throw new Error("Could not load the open season");
  if (!season) return { season: null, entries: [], leaderId: null };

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
  if (!entries.length) return { season, entries: [], leaderId: null };

  const entryIds = entries.map((entry) => entry.id);
  const { data: voteRows, error: votesError } = await supabase
    .from("smash_votes")
    .select("entry_id,voter_id,choice")
    .in("entry_id", entryIds);
  if (votesError) throw new Error("Could not load Smash or Pass votes");

  const stats = new Map<string, { smash: number; pass: number; mine: SmashChoice | null }>();
  for (const entry of entries) stats.set(entry.id, { smash: 0, pass: 0, mine: null });
  for (const vote of voteRows ?? []) {
    const stat = stats.get(vote.entry_id);
    if (!stat) continue;
    if (vote.choice === "smash") stat.smash += 1;
    else stat.pass += 1;
    if (vote.voter_id === currentUserId) stat.mine = vote.choice as SmashChoice;
  }

  const mapped: SmashEntry[] = entries.map((entry) => {
    const stat = stats.get(entry.id) ?? { smash: 0, pass: 0, mine: null };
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
    };
  });

  const ranked = [...mapped].filter((entry) => entry.is_visible && entry.totalVotes > 0);
  ranked.sort(compareSmashEntries);

  return { season, entries: mapped, leaderId: ranked[0]?.id ?? null };
}
