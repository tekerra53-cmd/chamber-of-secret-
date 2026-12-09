import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("username,status").eq("id", user.id).single();
  if (profile?.status !== "approved") redirect("/pending");

  return <main className="dashboard">
    <header className="dash-header"><div><div className="eyebrow">Season one · The Chamber</div><h1>Welcome, {profile.username}</h1><p className="muted">Every soul has a secret. Every secret has a price.</p></div><form action={signOut}><button className="button-secondary">Sign out</button></form></header>
    <section className="cards"><div className="stat-card"><small>Season points</small><strong>0</strong></div><div className="stat-card"><small>Individual rank</small><strong>Unranked</strong></div><div className="stat-card"><small>Team</small><strong>Unassigned</strong></div></section>
    <section className="panel"><h2>Competition foundation</h2><p className="muted">Your account is approved. Season standings, fixed teams, and game rooms will appear here as the competition modules are enabled.</p></section>
  </main>;
}
