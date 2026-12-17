import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { MemberBottomNav } from "@/components/member-bottom-nav";
import { SmashAdminUploadForm } from "@/components/smash/admin-upload-form";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { formatNigeriaDateTimeInput } from "@/lib/nigeria-time";
import {
  archiveSmashRound,
  archiveSeason,
  assignMemberToTeam,
  createSmashRound,
  createSeason,
  createTeam,
  deleteSmashComment,
  saveAnnouncement,
  setSmashEntryVisibility,
  updateAdminRole,
  updateMember,
  updateSeason,
  updateSmashVotingSchedule,
  updateTeam,
} from "./actions";

const tabs = ["members", "roles", "teams", "smash", "announcements", "audit"] as const;
type AdminTab = (typeof tabs)[number];
type SearchParams = { tab?: string; q?: string; status?: string };

function isAdminTab(value: string | undefined): value is AdminTab {
  return tabs.includes(value as AdminTab);
}

function dateInput(value: string) {
  return new Date(value).toISOString().slice(0, 10);
}

function SeasonCreationForm({ submitLabel }: { submitLabel: string }) {
  return (
    <form action={createSeason} className="admin-form-row">
      <label>Season name<input name="name" placeholder="Season II" maxLength={80} required /></label>
      <label>Start date<input name="startDate" type="date" required /></label>
      <label>Voting opens (WAT)<input name="votingOpensAt" type="datetime-local" required /></label>
      <label>Voting closes (WAT)<input name="votingClosesAt" type="datetime-local" required /></label>
      <button className="button">{submitLabel}</button>
    </form>
  );
}

function SmashRoundCreationForm() {
  return (
    <form action={createSmashRound} className="admin-form-row">
      <label>Round name<input name="name" placeholder="Smash or Pass · Round 2" maxLength={80} required /></label>
      <label>Start date<input name="startDate" type="date" required /></label>
      <label>Voting opens (WAT)<input name="votingOpensAt" type="datetime-local" required /></label>
      <label>Voting closes (WAT)<input name="votingClosesAt" type="datetime-local" required /></label>
      <button className="button">Start Smash or Pass round</button>
    </form>
  );
}

function embeddedUsername(value: unknown): string {
  const profile = (Array.isArray(value) ? value[0] : value) as { username?: unknown } | null;
  return typeof profile?.username === "string" ? profile.username : "Member";
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const activeTab = isAdminTab(params.tab) ? params.tab : "members";
  const query = (params.q ?? "").trim().slice(0, 100);
  const selectedStatus = ["approved", "suspended"].includes(params.status ?? "")
    ? params.status
    : "all";

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: role, error: roleError } = await supabase
    .from("admin_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (roleError) throw new Error("Could not verify Council permissions");
  if (role?.role !== "main_admin") redirect("/dashboard");

  const admin = createAdminSupabase();
  const [{ data: profiles, error: profilesError }, { data: authUsers, error: usersError }] =
    await Promise.all([
      admin
        .from("profiles")
        .select("id,username,status,created_at")
        .order("created_at", { ascending: false })
        .limit(1000),
      admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);
  if (profilesError) throw new Error("Could not load member profiles");
  if (usersError) throw new Error("Could not load member email addresses");

  const emailById = new Map(authUsers.users.map((authUser) => [authUser.id, authUser.email ?? ""]));
  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const allMembers = (profiles ?? []).map((profile) => ({
    ...profile,
    email: emailById.get(profile.id) ?? "",
  }));
  const members = allMembers.filter((member) => {
    const matchesStatus = selectedStatus === "all" || member.status === selectedStatus;
    const matchesQuery =
      !query ||
      member.username.toLowerCase().includes(query.toLowerCase()) ||
      member.email.toLowerCase().includes(query.toLowerCase());
    return matchesStatus && matchesQuery;
  });

  const [{ data: roles, error: rolesError }, { data: seasons, error: seasonsError }] =
    await Promise.all([
      admin.from("admin_roles").select("user_id,role,created_at").order("created_at"),
      admin.from("seasons").select("*").order("starts_at", { ascending: false }).limit(50),
    ]);
  if (rolesError) throw new Error("Could not load administrator roles");
  if (seasonsError) throw new Error("Could not load seasons");
  const openSeason = seasons?.find((season) => season.archived_at === null) ?? null;
  const pollClosed = Boolean(
    openSeason && new Date(openSeason.voting_closes_at).getTime() <= Date.now(),
  );
  const seasonEnded = Boolean(
    openSeason && new Date(openSeason.ends_at).getTime() <= Date.now(),
  );
  const isSmashTab = activeTab === "smash";
  const { data: smashRound, error: smashRoundError } =
    isSmashTab
      ? await admin
          .from("smash_rounds")
          .select("id,name,starts_at,voting_opens_at,voting_closes_at")
          .is("archived_at", null)
          .maybeSingle()
      : { data: null, error: null };
  if (smashRoundError) throw new Error("Could not load the current Smash or Pass round");
  const smashPollClosed = Boolean(
    smashRound && new Date(smashRound.voting_closes_at).getTime() <= Date.now(),
  );

  const [{ data: teams, error: teamsError }, { data: assignments, error: assignmentsError }] =
    activeTab === "teams" && openSeason
      ? await Promise.all([
          admin
            .from("teams")
            .select("id,name,emblem,description,captain_id,season_id,created_at")
            .eq("season_id", openSeason.id)
            .order("name"),
          admin.from("team_members").select("team_id,user_id"),
        ])
      : [{ data: [], error: null }, { data: [], error: null }];
  if (teamsError || assignmentsError) throw new Error("Could not load team details");

  const { data: announcements, error: announcementsError } =
    activeTab === "announcements"
      ? await admin
          .from("announcements")
          .select("id,title,body,published_at,created_at,updated_at")
          .order("updated_at", { ascending: false })
          .limit(100)
      : { data: [], error: null };
  if (announcementsError) throw new Error("Could not load announcements");

  const { data: auditEntries, error: auditError } =
    activeTab === "audit"
      ? await admin
          .from("admin_audit_log")
          .select("id,actor_id,action,target_id,details,created_at")
          .order("created_at", { ascending: false })
          .limit(100)
      : { data: [], error: null };
  if (auditError) throw new Error("Could not load the Council audit history");

  const { data: smashEntries, error: smashEntriesError } =
    isSmashTab && smashRound
      ? await admin
          .from("smash_entries")
          .select(
            "id,uploaded_by,media_url,media_type,caption,is_visible,created_at",
          )
          .eq("round_id", smashRound.id)
          .order("created_at", { ascending: true })
      : { data: [], error: null };
  if (smashEntriesError) {
    throw new Error(
      "Could not load Smash or Pass entries. Apply the Smash independent-rounds migration.",
    );
  }
  const smashEntryIds = (smashEntries ?? []).map((entry) => entry.id);
  const [{ data: smashVotes, error: smashVotesError }, { data: smashComments, error: smashCommentsError }] =
    isSmashTab && smashEntryIds.length
      ? await Promise.all([
          admin.from("smash_votes").select("entry_id,choice").in("entry_id", smashEntryIds),
          admin
            .from("smash_comments")
            .select("id,entry_id,author_id,body,created_at,profiles:author_id(username)")
            .in("entry_id", smashEntryIds)
            .order("created_at", { ascending: false })
            .limit(200),
        ])
      : [
          { data: [], error: null },
          { data: [], error: null },
        ];
  if (smashVotesError || smashCommentsError) {
    throw new Error("Could not load Smash or Pass verdicts or comments");
  }
  const smashStats = new Map<string, { smash: number; pass: number }>();
  for (const vote of smashVotes ?? []) {
    const stat = smashStats.get(vote.entry_id) ?? { smash: 0, pass: 0 };
    if (vote.choice === "smash") stat.smash += 1;
    else stat.pass += 1;
    smashStats.set(vote.entry_id, stat);
  }
  const smashEntryById = new Map((smashEntries ?? []).map((entry) => [entry.id, entry]));

  const membersById = new Map(allMembers.map((member) => [member.id, member]));
  const publishedStatus = (publishedAt: string | null) => publishedAt ? "published" : "draft";

  return (
    <main className="dashboard admin-dashboard">
      <header className="dash-header">
        <div>
          <div className="eyebrow">The Council · Main Administrator</div>
          <h1>Administration</h1>
          <p className="muted">Manage membership, competition structure, and community updates.</p>
        </div>
        <form action={signOut}><button className="button-secondary">Sign out</button></form>
      </header>

      <nav className="admin-tabs" aria-label="Administration sections">
        {tabs.map((tab) => (
          <Link
            aria-current={activeTab === tab ? "page" : undefined}
            className={activeTab === tab ? "active" : ""}
            href={`/admin?tab=${tab}`}
            key={tab}
          >
            {tab === "teams" ? "Teams & seasons" : tab === "smash" ? "Smash or Pass" : tab === "audit" ? "Audit history" : tab}
          </Link>
        ))}
      </nav>

      {activeTab === "members" && (
        <section className="panel">
          <div className="admin-section-heading">
            <div><h2>Member directory</h2><p className="muted">Search members, update their public usernames, or suspend access.</p></div>
            <span className="admin-count">{members.length} shown · {allMembers.length} total</span>
          </div>
          <form className="admin-filter" action="/admin">
            <input type="hidden" name="tab" value="members" />
            <input aria-label="Search members" name="q" defaultValue={query} placeholder="Search username or email" maxLength={100} />
            <select aria-label="Filter by status" name="status" defaultValue={selectedStatus}>
              <option value="all">All statuses</option>
              <option value="approved">Approved</option>
              <option value="suspended">Suspended</option>
            </select>
            <button className="button-secondary">Filter</button>
          </form>
          {members.length ? (
            <div className="admin-table-wrap">
              <table className="table admin-table">
                <thead><tr><th>Member</th><th>Email</th><th>Joined</th><th>Update profile</th></tr></thead>
                <tbody>
                  {members.map((member) => (
                    <tr key={member.id}>
                      <td><span className="member-username">{member.username}</span><small className={`member-status status-${member.status}`}>{member.status}</small></td>
                      <td>{member.email || "Unavailable"}</td>
                      <td>{new Date(member.created_at).toLocaleDateString()}</td>
                      <td>
                        <form action={updateMember} className="inline-edit">
                          <input type="hidden" name="userId" value={member.id} />
                          <input aria-label={`Username for ${member.username}`} name="username" defaultValue={member.username} minLength={3} maxLength={24} required />
                          <select aria-label={`Status for ${member.username}`} name="status" defaultValue={member.status}>
                            <option value="approved">Approved</option>
                            <option value="suspended">Suspended</option>
                          </select>
                          <button className="button-secondary">Save</button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="empty">No members match these filters.</div>}
        </section>
      )}

      {activeTab === "roles" && (
        <section className="panel">
          <div className="admin-section-heading"><div><h2>Administrator access</h2><p className="muted">Only a main administrator can change privileged roles. The final main administrator cannot be removed.</p></div></div>
          {allMembers.length ? (
            <div className="admin-table-wrap">
              <table className="table admin-table">
                <thead><tr><th>Member</th><th>Current access</th><th>Set access</th></tr></thead>
                <tbody>
                  {allMembers.map((member) => {
                    const currentRole = roles?.find((entry) => entry.user_id === member.id)?.role ?? "player";
                    return <tr key={member.id}>
                      <td>{member.username}<small className="member-status">{member.email}</small></td>
                      <td className="status">{currentRole.replace("_", " ")}</td>
                      <td><form action={updateAdminRole} className="inline-edit">
                        <input type="hidden" name="userId" value={member.id} />
                        <select aria-label={`Role for ${member.username}`} name="role" defaultValue={currentRole}>
                          <option value="player">Player</option>
                          <option value="moderator">Moderator</option>
                          <option value="main_admin">Main administrator</option>
                        </select>
                        <button className="button-secondary">Save role</button>
                      </form></td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
          ) : <div className="empty">No member profiles yet.</div>}
        </section>
      )}

      {activeTab === "teams" && (
        <>
          <section className="panel" id="season-control">
            <div className="admin-section-heading">
              <div><h2>Season control</h2><p className="muted">Seasons are 14 days. Archive a season before opening its successor.</p></div>
            </div>
            {openSeason ? (
              <div className="season-editor">
                <form action={updateSeason} className="admin-form-row">
                  <input type="hidden" name="seasonId" value={openSeason.id} />
                  <label>Season name<input name="name" defaultValue={openSeason.name} maxLength={80} required /></label>
                  <label>Starts<input name="startDate" type="date" defaultValue={dateInput(openSeason.starts_at)} required /></label>
                  <label>Ends<input name="endDate" type="date" defaultValue={dateInput(openSeason.ends_at)} required /></label>
                  <button className="button-secondary">Save dates</button>
                </form>
                <p className="muted">Open season · {new Date(openSeason.starts_at).toLocaleDateString()} – {new Date(openSeason.ends_at).toLocaleDateString()}</p>
                {seasonEnded && !pollClosed && (
                  <p className="muted">Wait for the poll to close before archiving this season.</p>
                )}
                {seasonEnded && pollClosed && (
                  <form action={archiveSeason}>
                    <input type="hidden" name="seasonId" value={openSeason.id} />
                    <button className="button-secondary">Archive ended season</button>
                  </form>
                )}
              </div>
            ) : (
              <SeasonCreationForm submitLabel="Create 14-day season" />
            )}
            {seasons?.filter((season) => season.archived_at !== null).length ? (
              <details className="archive-list"><summary>Archived seasons</summary>
                <ul>{seasons.filter((season) => season.archived_at !== null).map((season) => <li key={season.id}>{season.name} · {new Date(season.starts_at).toLocaleDateString()} – {new Date(season.ends_at).toLocaleDateString()}</li>)}</ul>
              </details>
            ) : null}
          </section>

          <section className="panel">
            <div className="admin-section-heading"><div><h2>Fixed teams</h2><p className="muted">{openSeason ? `Teams for ${openSeason.name}. A member can belong to one team in this season.` : "Open a season before creating teams."}</p></div></div>
            {openSeason && <form action={createTeam} className="admin-form-row">
              <label>Team name<input name="name" maxLength={50} required /></label>
              <label>Emblem<input name="emblem" defaultValue="♜" maxLength={8} required /></label>
              <label className="grow">Description<input name="description" maxLength={500} /></label>
              <button className="button">Create team</button>
            </form>}
            {teams?.length ? (
              <div className="team-admin-grid">
                {teams.map((team) => {
                  const teamMembers = (assignments ?? [])
                    .filter((assignment) => assignment.team_id === team.id)
                    .map((assignment) => membersById.get(assignment.user_id))
                    .filter((member): member is NonNullable<typeof member> => Boolean(member));
                  return <article className="team-admin-card" key={team.id}>
                    <form action={updateTeam} className="team-edit-form">
                      <input type="hidden" name="teamId" value={team.id} />
                      <div className="team-title"><span className="team-emblem">{team.emblem}</span><strong>{team.name}</strong></div>
                      <label>Name<input name="name" defaultValue={team.name} maxLength={50} required /></label>
                      <label>Emblem<input name="emblem" defaultValue={team.emblem} maxLength={8} required /></label>
                      <label>Description<input name="description" defaultValue={team.description} maxLength={500} /></label>
                      <label>Captain<select name="captainId" defaultValue={team.captain_id ?? ""}><option value="">No captain</option>{teamMembers.map((member) => <option key={member.id} value={member.id}>{member.username}</option>)}</select></label>
                      <button className="button-secondary">Save team</button>
                    </form>
                    <div className="team-roster"><h3>Roster · {teamMembers.length}</h3>
                      {teamMembers.length ? teamMembers.map((member) => <div className="roster-row" key={member.id}>
                        <span>{member.username}</span>
                        <form action={assignMemberToTeam}><input type="hidden" name="userId" value={member.id}/><input type="hidden" name="teamId" value=""/><button className="text-button">Remove</button></form>
                      </div>) : <p className="muted">No assigned players.</p>}
                      <form action={assignMemberToTeam} className="assign-form">
                        <input type="hidden" name="teamId" value={team.id}/>
                        <select name="userId" aria-label={`Choose a member for ${team.name}`} defaultValue="" required>
                          <option value="" disabled>Assign approved member…</option>
                          {allMembers.filter((member) => member.status === "approved").map((member) => <option key={member.id} value={member.id}>{member.username}</option>)}
                        </select>
                        <button className="button-secondary">Assign</button>
                      </form>
                    </div>
                  </article>;
                })}
              </div>
            ) : openSeason ? <div className="empty">No teams in this season yet.</div> : null}
          </section>
        </>
      )}

      {activeTab === "smash" && (
        <>
          <section className="panel">
            <div className="admin-section-heading">
              <div>
                <h2>Start a new Smash or Pass round</h2>
                <p className="muted">
                  This round is separate from seasons for other games. Choose when it starts and when voting opens and closes, then add cards below.
                </p>
              </div>
            </div>
            {smashRound ? (
              <div className="season-editor">
                <p className="muted">
                  {smashPollClosed
                    ? `${smashRound.name} voting has closed. Archive this round to open the next one.`
                    : `${smashRound.name} is active until voting closes; archive it then to open the next round.`}
                </p>
                {smashPollClosed && (
                  <form action={archiveSmashRound}>
                    <input type="hidden" name="roundId" value={smashRound.id} />
                    <button className="button-secondary">Archive closed round</button>
                  </form>
                )}
              </div>
            ) : (
              <SmashRoundCreationForm />
            )}
          </section>

          <section className="panel">
            <div className="admin-section-heading">
              <div>
                <h2>Voting schedule</h2>
                <p className="muted">
                  Set when members can vote using Nigerian time (WAT, UTC+1). Once the poll closes,
                  its results and gallery are locked.
                </p>
              </div>
              {smashRound && <span className="admin-count">{smashRound.name}</span>}
            </div>
            {smashRound && !smashPollClosed ? (
              <form action={updateSmashVotingSchedule} className="admin-form-row">
                <input type="hidden" name="roundId" value={smashRound.id} />
                <label>
                  Voting opens (WAT)
                  <input
                    name="votingOpensAt"
                    type="datetime-local"
                    defaultValue={formatNigeriaDateTimeInput(smashRound.voting_opens_at)}
                    required
                  />
                </label>
                <label>
                  Voting closes (WAT)
                  <input
                    name="votingClosesAt"
                    type="datetime-local"
                    defaultValue={formatNigeriaDateTimeInput(smashRound.voting_closes_at)}
                    required
                  />
                </label>
                <button className="button-secondary">Save poll schedule</button>
              </form>
            ) : smashRound ? (
              <div className="empty">The poll is closed. Its schedule and final results are locked.</div>
            ) : (
              <div className="empty">Start a Smash or Pass round above to set its voting schedule.</div>
            )}
          </section>

          <section className="panel">
            <div className="admin-section-heading">
              <div><h2>Curate the gallery</h2><p className="muted">Upload the photos and videos members will see and vote on. Hide a card to close it to voting; existing votes are retained.</p></div>
              <span className="admin-count">{smashEntries?.length ?? 0} entries · {smashRound?.name ?? "no open round"}</span>
            </div>
            {!smashRound ? (
              <div className="empty">Start a Smash or Pass round before publishing media.</div>
            ) : (
              <>
                {smashPollClosed ? (
                  <div className="empty">The poll is closed; the gallery can no longer be changed.</div>
                ) : (
                  <SmashAdminUploadForm roundId={smashRound.id} userId={user.id} />
                )}
                {smashEntries?.length ? <div className="admin-table-wrap">
                <table className="table admin-table">
                  <thead><tr><th>Uploaded by</th><th>Media</th><th>Caption</th><th>Verdicts</th><th>Visibility</th></tr></thead>
                  <tbody>
                    {smashEntries.map((entry) => {
                      const stat = smashStats.get(entry.id) ?? { smash: 0, pass: 0 };
                      const total = stat.smash + stat.pass;
                      const percent = total ? Math.round((stat.smash / total) * 100) : 0;
                      return (
                        <tr key={entry.id}>
                          <td><span className="member-username">{membersById.get(entry.uploaded_by)?.username ?? "Council"}</span><small className="member-status">{new Date(entry.created_at).toLocaleDateString()}</small></td>
                          <td>
                            <a href={entry.media_url} rel="noreferrer" target="_blank">
                              {entry.media_type === "video" ? (
                                <video className="leader-thumb" playsInline preload="metadata" src={entry.media_url} />
                              ) : (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img alt="Smash or Pass gallery media" className="leader-thumb" src={entry.media_url} />
                              )}
                            </a>
                            <small className="member-status">{entry.media_type}</small>
                          </td>
                          <td>{entry.caption || "—"}</td>
                          <td>{total ? `${percent}% smash (${stat.smash} / ${stat.pass})` : "No verdicts"}</td>
                          <td>
                            <span className={entry.is_visible ? "status announcement-published" : "status-rejected"}>{entry.is_visible ? "Visible" : "Hidden"}</span>
                            {!smashPollClosed && (
                              <form action={setSmashEntryVisibility} className="assign-form">
                                <input type="hidden" name="entryId" value={entry.id} />
                                <input type="hidden" name="visible" value={entry.is_visible ? "false" : "true"} />
                                <button className="button-secondary">{entry.is_visible ? "Hide entry" : "Restore entry"}</button>
                              </form>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div> : <div className="empty">No cards have been published in this round.</div>}
              </>
            )}
          </section>

          <section className="panel">
            <div className="admin-section-heading">
              <div><h2>Smash or Pass comments</h2><p className="muted">Latest comments across this round’s entries.</p></div>
              <span className="admin-count">{smashComments?.length ?? 0} shown</span>
            </div>
            {smashComments?.length ? (
              <div className="admin-table-wrap">
                <table className="table admin-table">
                  <thead><tr><th>When</th><th>Author</th><th>Participant</th><th>Comment</th><th>Action</th></tr></thead>
                  <tbody>
                    {smashComments.map((comment) => (
                      <tr key={comment.id}>
                        <td>{new Date(comment.created_at).toLocaleString()}</td>
                        <td>{embeddedUsername(comment.profiles) !== "Member" ? embeddedUsername(comment.profiles) : membersById.get(comment.author_id)?.username ?? "Member"}</td>
                        <td>{smashEntryById.has(comment.entry_id) ? "Chamber gallery" : "Archived entry"}</td>
                        <td>{comment.body}</td>
                        <td>
                          <form action={deleteSmashComment}>
                            <input type="hidden" name="commentId" value={comment.id} />
                            <button className="text-button">Delete</button>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div className="empty">No Smash or Pass comments in this round.</div>}
          </section>
        </>
      )}

      {activeTab === "announcements" && (
        <section className="panel">
          <div className="admin-section-heading"><div><h2>Community announcements</h2><p className="muted">Draft, publish, and update notices shown to approved members.</p></div></div>
          <form action={saveAnnouncement} className="announcement-form">
            <h3>New announcement</h3>
            <label>Title<input name="title" maxLength={120} required /></label>
            <label>Message<textarea name="body" rows={4} maxLength={5000} required /></label>
            <label>Visibility<select name="published" defaultValue="draft"><option value="draft">Save draft</option><option value="published">Publish now</option></select></label>
            <button className="button">Create announcement</button>
          </form>
          {announcements?.length ? <div className="announcement-list">
            {announcements.map((announcement) => <form action={saveAnnouncement} className="announcement-edit" key={announcement.id}>
              <input type="hidden" name="announcementId" value={announcement.id}/>
              <label>Title<input name="title" defaultValue={announcement.title} maxLength={120} required /></label>
              <label>Message<textarea name="body" defaultValue={announcement.body} rows={3} maxLength={5000} required /></label>
              <div className="announcement-actions"><span className={`status announcement-${publishedStatus(announcement.published_at)}`}>{publishedStatus(announcement.published_at)}</span>
                <select name="published" defaultValue={publishedStatus(announcement.published_at)}><option value="draft">Draft</option><option value="published">Published</option></select>
                <button className="button-secondary">Save</button>
              </div>
            </form>)}
          </div> : <div className="empty">No announcements yet.</div>}
        </section>
      )}

      {activeTab === "audit" && (
        <section className="panel">
          <div className="admin-section-heading"><div><h2>Council audit history</h2><p className="muted">Latest 100 administrative changes. Entries are retained as a permanent accountability trail.</p></div></div>
          {auditEntries?.length ? <div className="admin-table-wrap">
            <table className="table admin-table audit-table">
              <thead><tr><th>When</th><th>Administrator</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
              <tbody>{auditEntries.map((entry) => <tr key={entry.id}>
                <td>{new Date(entry.created_at).toLocaleString()}</td>
                <td>{membersById.get(entry.actor_id)?.username ?? emailById.get(entry.actor_id) ?? "Unknown"}</td>
                <td>{entry.action}</td>
                <td>{entry.target_id ? membersById.get(entry.target_id)?.username ?? entry.target_id : "—"}</td>
                <td><code>{JSON.stringify(entry.details)}</code></td>
              </tr>)}</tbody>
            </table>
          </div> : <div className="empty">No Council actions have been recorded.</div>}
        </section>
      )}

      <footer className="admin-footer"><Link href="/dashboard">Return to The Chamber</Link><span>·</span><Link href="/profile">Your profile</Link><span>·</span><span>{profileById.get(user.id)?.username ?? user.email}</span></footer>
      <MemberBottomNav />
    </main>
  );
}
