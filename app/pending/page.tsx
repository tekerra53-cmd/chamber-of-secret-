import { createServerSupabase } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";

export default async function PendingPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("status,username_set")
    .eq("id", user.id)
    .single();
  if (error || !profile) throw new Error("Could not load your account profile");
  if (profile.status === "approved") {
    redirect(profile.username_set ? "/dashboard" : "/choose-username");
  }

  return <main className="auth-wrap"><section className="auth-card">
    <div className="auth-brand">♛ CHAMBER OF SECRETS</div><h1>Account unavailable</h1>
    <p className="muted centered">This account is currently <strong className="status">{profile.status}</strong> and cannot access the Chamber. Contact the Council if you think this is a mistake.</p>
    <form action={signOut} className="auth-bottom"><button className="button-secondary">Sign out</button></form>
  </section></main>;
}
