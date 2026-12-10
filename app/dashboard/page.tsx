import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("username,status").eq("id", user.id).single();
  if (profile?.status !== "approved") redirect("/pending");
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
    <header className="dash-header"><div><div className="eyebrow">Season one · The Chamber</div><h1>Welcome, {profile.username}</h1><p className="muted">Every soul has a secret. Every secret has a price.</p></div><div className="dashboard-actions">{role?.role === "main_admin" && <a className="button-secondary" href="/admin">Open Council</a>}<form action={signOut}><button className="button-secondary">Sign out</button></form></div></header>
    <section className="cards"><div className="stat-card"><small>Season points</small><strong>0</strong></div><div className="stat-card"><small>Individual rank</small><strong>Unranked</strong></div><div className="stat-card"><small>Team</small><strong>Unassigned</strong></div></section>
    <section className="panel"><h2>Latest announcements</h2>{announcements?.length ? <div className="dashboard-announcements">{announcements.map((announcement) => <article key={announcement.id}><div className="announcement-date">{announcement.published_at ? new Date(announcement.published_at).toLocaleDateString() : ""}</div><h3>{announcement.title}</h3><p>{announcement.body}</p></article>)}</div> : <div className="empty">No announcements at this time.</div>}</section>
    <section className="panel"><h2>Competition foundation</h2><p className="muted">Your account is approved. Season standings, fixed teams, and game rooms will appear here as the competition modules are enabled.</p></section>
  </main>;
}
