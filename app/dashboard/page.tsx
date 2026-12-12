import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("username,status,username_set")
    .eq("id", user.id)
    .single();
  if (profileError || !profile) throw new Error("Could not load your account profile");
  if (profile?.status !== "approved") redirect("/pending");
  if (!profile.username_set) redirect("/choose-username");
  const { data: role, error: roleError } = await supabase
    .from("admin_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (roleError) throw new Error("Could not verify account access");
  const { data: announcements, error: announcementsError } = await supabase
    .from("announcements")
    .select("id,title,body,published_at")
    .not("published_at", "is", null)
    .order("published_at", { ascending: false })
    .limit(5);
  if (announcementsError) throw new Error("Could not load announcements");

  return <main className="dashboard">
    <header className="dash-header"><div><div className="eyebrow">Season one · The Chamber</div><h1>Welcome, {profile.username}</h1><p className="muted">Every soul has a secret. Every secret has a price.</p></div><div className="dashboard-actions"><Link className="button-secondary" href="/games">Games</Link><Link className="button-secondary" href="/leaderboard">Leaderboard</Link><Link className="button-secondary" href="/games/smash-or-pass">Smash or Pass</Link>{role?.role === "main_admin" && <a className="button-secondary" href="/admin">Open Council</a>}<form action={signOut}><button className="button-secondary">Sign out</button></form></div></header>
    <section className="cards"><div className="stat-card"><small>Season points</small><strong>0</strong></div><div className="stat-card"><small>Individual rank</small><strong>Unranked</strong></div><div className="stat-card"><small>Team</small><strong>Unassigned</strong></div></section>
    <section className="panel"><h2>Latest announcements</h2>{announcements?.length ? <div className="dashboard-announcements">{announcements.map((announcement) => <article key={announcement.id}><div className="announcement-date">{announcement.published_at ? new Date(announcement.published_at).toLocaleDateString() : ""}</div><h3>{announcement.title}</h3><p>{announcement.body}</p></article>)}</div> : <div className="empty">No announcements at this time.</div>}</section>
    <section className="panel"><div className="admin-section-heading"><div><h2>Smash or Pass</h2><p className="muted">Enter this round, judge the other souls in the Chamber, and follow the crown on the leaderboard.</p></div><Link className="button" href="/games/smash-or-pass">Smash or Pass</Link></div></section>
    <section className="panel"><div className="admin-section-heading"><div><h2>More games are coming</h2><p className="muted">Smash or Pass is ready to play. Explore the upcoming games in the vault.</p></div><Link className="button-secondary" href="/games">Browse games</Link></div></section>
  </main>;
}
